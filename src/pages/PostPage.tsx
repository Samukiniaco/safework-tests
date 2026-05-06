import React, { useEffect, useState } from 'react';
import { useParams, useNavigate } from 'react-router-dom';
import { ArrowLeft, Loader2 } from 'lucide-react';
import { supabase } from '@/integrations/supabase/client';
import PostCard from '@/components/PostCard';
import BottomNav from '@/components/BottomNav';
import type { Post, Comment } from '@/contexts/PostsContext';

const buildTree = (flat: any[], profilesMap: Map<string, any>, likesMap: Map<string, string[]>): Comment[] => {
  const map = new Map<string, Comment>();
  const roots: Comment[] = [];
  flat.forEach((c) => {
    const p = profilesMap.get(c.user_id);
    const likedBy = likesMap.get(c.id) || [];
    map.set(c.id, {
      ...c,
      authorName: p?.name || 'Usuário',
      authorAvatar: p?.avatar || '',
      authorRole: p?.role || '',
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

const PostPage: React.FC = () => {
  const { id } = useParams<{ id: string }>();
  const navigate = useNavigate();
  const [post, setPost] = useState<Post | null>(null);
  const [loading, setLoading] = useState(true);
  const [notFound, setNotFound] = useState(false);

  useEffect(() => {
    if (!id) return;
    let cancelled = false;
    (async () => {
      setLoading(true);
      const { data: pData, error } = await supabase.from('posts').select('*').eq('id', id).maybeSingle();
      if (cancelled) return;
      if (error || !pData) {
        setNotFound(true); setLoading(false); return;
      }
      const [comm, plikes, clikes, reps, profs] = await Promise.all([
        supabase.from('comments').select('*').eq('post_id', id).order('created_at', { ascending: true }),
        supabase.from('post_likes').select('user_id').eq('post_id', id),
        supabase.from('comment_likes').select('*'),
        supabase.from('post_reposts').select('user_id').eq('post_id', id),
        supabase.from('profiles').select('user_id, name, avatar, role'),
      ]);
      const profMap = new Map<string, any>();
      (profs.data || []).forEach((p) => profMap.set(p.user_id, p));
      const clMap = new Map<string, string[]>();
      (clikes.data || []).forEach((l: any) => {
        const arr = clMap.get(l.comment_id) || []; arr.push(l.user_id); clMap.set(l.comment_id, arr);
      });
      const likedBy = (plikes.data || []).map((l: any) => l.user_id);
      const repostedBy = (reps.data || []).map((l: any) => l.user_id);
      const profile = profMap.get(pData.user_id);
      setPost({
        ...pData,
        media: (Array.isArray(pData.media) ? pData.media : []) as any,
        authorName: profile?.name || 'Usuário',
        authorAvatar: profile?.avatar || '',
        authorRole: profile?.role || '',
        likes: likedBy.length,
        likedBy,
        comments: buildTree(comm.data || [], profMap, clMap),
        reposts: repostedBy.length,
        repostedBy,
      } as unknown as Post);
      setLoading(false);
    })();
    return () => { cancelled = true; };
  }, [id]);

  // Update document title for share previews
  useEffect(() => {
    if (post) {
      const snippet = (post.content || 'Post').slice(0, 80);
      document.title = `${post.authorName} no SafeWork — ${snippet}`;
    }
    return () => { document.title = 'SafeWork — Segurança do Trabalho'; };
  }, [post]);

  return (
    <div className="min-h-screen bg-background pb-20">
      <header className="sticky top-0 bg-card border-b border-border z-40 px-4 h-14 flex items-center gap-3">
        <button onClick={() => navigate(-1)} className="text-muted-foreground hover:text-foreground" aria-label="Voltar">
          <ArrowLeft className="w-5 h-5" />
        </button>
        <h1 className="font-display font-semibold text-foreground">Post</h1>
      </header>
      <div className="max-w-lg mx-auto p-4">
        {loading && (
          <div className="flex justify-center py-12 text-muted-foreground"><Loader2 className="w-5 h-5 animate-spin" /></div>
        )}
        {!loading && notFound && (
          <p className="text-center py-12 text-sm text-muted-foreground">Post não encontrado ou foi removido.</p>
        )}
        {!loading && post && <PostCard post={post} />}
      </div>
      <BottomNav />
    </div>
  );
};

export default PostPage;