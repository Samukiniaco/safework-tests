import React, { createContext, useContext, useEffect, useState, useCallback } from 'react';
import { supabase } from '@/integrations/supabase/client';
import { useAuth } from './AuthContext';

export interface MediaAttachment {
  type: 'image' | 'video' | 'document' | 'gif';
  url: string;
  name?: string;
  mimeType?: string;
}

export interface Comment {
  id: string;
  post_id: string;
  user_id: string;
  parent_comment_id: string | null;
  content: string;
  created_at: string;
  authorName: string;
  authorAvatar: string;
  authorRole: string;
  likes: number;
  likedBy: string[];
  replies: Comment[];
}

export interface Post {
  id: string;
  user_id: string;
  content: string;
  media: MediaAttachment[];
  repost_of: string | null;
  created_at: string;
  authorName: string;
  authorAvatar: string;
  authorRole: string;
  likes: number;
  likedBy: string[];
  comments: Comment[];
  reposts: number;
  repostedBy: string[];
  repostAuthorName?: string;
  status?: 'pending' | 'sent' | 'error';
}

interface PostsContextType {
  posts: Post[];
  loading: boolean;
  addPost: (content: string, media: MediaAttachment[]) => Promise<void>;
  toggleLike: (postId: string) => Promise<void>;
  addComment: (postId: string, content: string) => Promise<void>;
  addReply: (postId: string, parentCommentId: string, content: string) => Promise<void>;
  toggleCommentLike: (postId: string, commentId: string) => Promise<void>;
  repost: (postId: string) => Promise<void>;
  deletePost: (postId: string) => Promise<void>;
  refresh: () => Promise<void>;
}

const PostsContext = createContext<PostsContextType | null>(null);

export const usePosts = () => {
  const ctx = useContext(PostsContext);
  if (!ctx) throw new Error('usePosts must be used within PostsProvider');
  return ctx;
};

const buildCommentTree = (flat: any[], profilesMap: Map<string, any>, likesMap: Map<string, string[]>): Comment[] => {
  const map = new Map<string, Comment>();
  const roots: Comment[] = [];
  flat.forEach((c) => {
    const profile = profilesMap.get(c.user_id);
    const likedBy = likesMap.get(c.id) || [];
    map.set(c.id, {
      ...c,
      authorName: profile?.name || 'Usuário',
      authorAvatar: profile?.avatar || '',
      authorRole: profile?.role || '',
      likes: likedBy.length,
      likedBy,
      replies: [],
    });
  });
  map.forEach((c) => {
    if (c.parent_comment_id && map.has(c.parent_comment_id)) {
      map.get(c.parent_comment_id)!.replies.push(c);
    } else {
      roots.push(c);
    }
  });
  return roots;
};

export const PostsProvider: React.FC<{ children: React.ReactNode }> = ({ children }) => {
  const { user, isAuthenticated } = useAuth();
  const [posts, setPosts] = useState<Post[]>([]);
  const [loading, setLoading] = useState(true);

  const fetchAll = useCallback(async () => {
    setLoading((prev) => prev);
    const [postsRes, commentsRes, postLikesRes, commentLikesRes, repostsRes, profilesRes] = await Promise.all([
      supabase.from('posts').select('*').order('created_at', { ascending: false }).limit(200),
      supabase.from('comments').select('*').order('created_at', { ascending: true }),
      supabase.from('post_likes').select('*'),
      supabase.from('comment_likes').select('*'),
      supabase.from('post_reposts').select('*'),
      supabase.from('profiles').select('user_id, name, avatar, role'),
    ]);

    const profilesMap = new Map<string, any>();
    (profilesRes.data || []).forEach((p) => profilesMap.set(p.user_id, p));

    const postLikesMap = new Map<string, string[]>();
    (postLikesRes.data || []).forEach((l) => {
      const arr = postLikesMap.get(l.post_id) || [];
      arr.push(l.user_id);
      postLikesMap.set(l.post_id, arr);
    });

    const commentLikesMap = new Map<string, string[]>();
    (commentLikesRes.data || []).forEach((l) => {
      const arr = commentLikesMap.get(l.comment_id) || [];
      arr.push(l.user_id);
      commentLikesMap.set(l.comment_id, arr);
    });

    const repostsMap = new Map<string, string[]>();
    (repostsRes.data || []).forEach((r) => {
      const arr = repostsMap.get(r.post_id) || [];
      arr.push(r.user_id);
      repostsMap.set(r.post_id, arr);
    });

    const commentsByPost = new Map<string, any[]>();
    (commentsRes.data || []).forEach((c) => {
      const arr = commentsByPost.get(c.post_id) || [];
      arr.push(c);
      commentsByPost.set(c.post_id, arr);
    });

    const postsList = (postsRes.data || []) as any[];
    const postsById = new Map(postsList.map((p) => [p.id, p]));

    const enriched: Post[] = postsList.map((p) => {
      const profile = profilesMap.get(p.user_id);
      const likedBy = postLikesMap.get(p.id) || [];
      const repostedBy = repostsMap.get(p.id) || [];
      const flatComments = commentsByPost.get(p.id) || [];
      const original = p.repost_of ? postsById.get(p.repost_of) : null;
      const originalProfile = original ? profilesMap.get(original.user_id) : null;
      return {
        ...p,
        media: Array.isArray(p.media) ? p.media : [],
        authorName: profile?.name || 'Usuário',
        authorAvatar: profile?.avatar || '',
        authorRole: profile?.role || '',
        likes: likedBy.length,
        likedBy,
        comments: buildCommentTree(flatComments, profilesMap, commentLikesMap),
        reposts: repostedBy.length,
        repostedBy,
        repostAuthorName: originalProfile?.name,
      };
    });
    // Preserve any optimistic posts that haven't been confirmed by realtime yet.
    setPosts((prev) => {
      const pending = prev.filter((p) => p.status === 'pending');
      const realIds = new Set(enriched.map((p) => p.id));
      const stillPending = pending.filter((p) => !realIds.has(p.id));
      return [...stillPending, ...enriched];
    });
    setLoading(false);
  }, []);

  useEffect(() => {
    if (!isAuthenticated) {
      setPosts([]);
      setLoading(false);
      return;
    }
    fetchAll();

    const channel = supabase
      .channel('hw-posts-realtime')
      .on('postgres_changes', { event: '*', schema: 'public', table: 'posts' }, () => fetchAll())
      .on('postgres_changes', { event: '*', schema: 'public', table: 'comments' }, () => fetchAll())
      .on('postgres_changes', { event: '*', schema: 'public', table: 'post_likes' }, () => fetchAll())
      .on('postgres_changes', { event: '*', schema: 'public', table: 'comment_likes' }, () => fetchAll())
      .on('postgres_changes', { event: '*', schema: 'public', table: 'post_reposts' }, () => fetchAll())
      .subscribe();
    return () => {
      supabase.removeChannel(channel);
    };
  }, [isAuthenticated, fetchAll]);

  const addPost = useCallback(async (content: string, media: MediaAttachment[]) => {
    if (!user) return;
    const tempId = `tmp-${Date.now()}-${Math.random().toString(36).slice(2, 8)}`;
    // Optimistic insert (post appears immediately with "Publicando...")
    const optimistic: Post = {
      id: tempId,
      user_id: user.id,
      content,
      media,
      repost_of: null,
      created_at: new Date().toISOString(),
      authorName: '',
      authorAvatar: '',
      authorRole: '',
      likes: 0,
      likedBy: [],
      comments: [],
      reposts: 0,
      repostedBy: [],
      status: 'pending',
    };
    setPosts((prev) => [optimistic, ...prev]);
    const { data, error } = await supabase
      .from('posts')
      .insert({ user_id: user.id, content, media: media as any })
      .select()
      .maybeSingle();
    if (error || !data) {
      setPosts((prev) => prev.map((p) => (p.id === tempId ? { ...p, status: 'error' } : p)));
      throw error;
    }
    // Replace temp with real id; realtime will then refetch with full enrichment.
    setPosts((prev) => prev.map((p) => (p.id === tempId ? { ...p, id: data.id, created_at: data.created_at, status: 'sent' } : p)));
  }, [user]);

  const toggleLike = useCallback(async (postId: string) => {
    if (!user) return;
    const post = posts.find((p) => p.id === postId);
    const liked = post?.likedBy.includes(user.id);
    // Optimistic update
    setPosts((prev) => prev.map((p) => {
      if (p.id !== postId) return p;
      const nextLikedBy = liked ? p.likedBy.filter((id) => id !== user.id) : [...p.likedBy, user.id];
      return { ...p, likedBy: nextLikedBy, likes: nextLikedBy.length };
    }));
    try {
      if (liked) {
        await supabase.from('post_likes').delete().eq('post_id', postId).eq('user_id', user.id);
      } else {
        await supabase.from('post_likes').insert({ post_id: postId, user_id: user.id });
      }
    } catch (e) {
      // Revert on failure
      setPosts((prev) => prev.map((p) => {
        if (p.id !== postId) return p;
        const nextLikedBy = liked ? [...p.likedBy, user.id] : p.likedBy.filter((id) => id !== user.id);
        return { ...p, likedBy: nextLikedBy, likes: nextLikedBy.length };
      }));
      throw e;
    }
  }, [user, posts]);

  const addComment = useCallback(async (postId: string, content: string) => {
    if (!user) return;
    const tempId = `tmp-c-${Date.now()}`;
    const optimistic: Comment = {
      id: tempId, post_id: postId, user_id: user.id, parent_comment_id: null,
      content, created_at: new Date().toISOString(),
      authorName: 'Você', authorAvatar: '', authorRole: '',
      likes: 0, likedBy: [], replies: [],
    };
    setPosts((prev) => prev.map((p) => p.id === postId ? { ...p, comments: [...p.comments, optimistic] } : p));
    const { error } = await supabase.from('comments').insert({ post_id: postId, user_id: user.id, content, parent_comment_id: null });
    if (error) {
      setPosts((prev) => prev.map((p) => p.id === postId ? { ...p, comments: p.comments.filter((c) => c.id !== tempId) } : p));
      throw error;
    }
  }, [user]);

  const addReply = useCallback(async (postId: string, parentCommentId: string, content: string) => {
    if (!user) return;
    await supabase.from('comments').insert({ post_id: postId, user_id: user.id, content, parent_comment_id: parentCommentId });
  }, [user]);

  const toggleCommentLike = useCallback(async (postId: string, commentId: string) => {
    if (!user) return;
    // Find comment in tree
    const findComment = (list: Comment[]): Comment | undefined => {
      for (const c of list) {
        if (c.id === commentId) return c;
        const found = findComment(c.replies);
        if (found) return found;
      }
    };
    const post = posts.find((p) => p.id === postId);
    const c = post ? findComment(post.comments) : undefined;
    const liked = c?.likedBy.includes(user.id);
    if (liked) {
      await supabase.from('comment_likes').delete().eq('comment_id', commentId).eq('user_id', user.id);
    } else {
      await supabase.from('comment_likes').insert({ comment_id: commentId, user_id: user.id });
    }
  }, [user, posts]);

  const repost = useCallback(async (postId: string) => {
    if (!user) return;
    const original = posts.find((p) => p.id === postId);
    if (!original) return;
    if (original.repostedBy.includes(user.id)) return;
    await supabase.from('post_reposts').insert({ post_id: postId, user_id: user.id });
    await supabase.from('posts').insert({
      user_id: user.id,
      content: original.content,
      media: original.media as any,
      repost_of: postId,
    });
  }, [user, posts]);

  const deletePost = useCallback(async (postId: string) => {
    if (!user) return;
    await supabase.from('posts').delete().eq('id', postId).eq('user_id', user.id);
  }, [user]);

  return (
    <PostsContext.Provider
      value={{
        posts,
        loading,
        addPost,
        toggleLike,
        addComment,
        addReply,
        toggleCommentLike,
        repost,
        deletePost,
        refresh: fetchAll,
      }}
    >
      {children}
    </PostsContext.Provider>
  );
};
