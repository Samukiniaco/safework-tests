import React, { createContext, useCallback, useContext, useEffect, useMemo, useState } from 'react';
import { supabase } from '@/integrations/supabase/client';
import { useAuth } from './AuthContext';

export interface AnnouncementMedia {
  type: 'image' | 'document' | 'video';
  url: string;
  name?: string;
  mimeType?: string;
  durationSec?: number;
}

export interface AnnouncementComment {
  id: string;
  announcement_id: string;
  user_id: string;
  parent_comment_id: string | null;
  content: string;
  created_at: string;
  authorName?: string;
  authorAvatar?: string;
}

export interface Announcement {
  id: string;
  user_id: string;
  content: string;
  media: AnnouncementMedia[];
  created_at: string;
  expires_at: string;
  repost_of?: string | null;
  authorName?: string;
  authorAvatar?: string;
  originalAuthorName?: string;
  originalAuthorId?: string;
  likeCount: number;
  commentCount: number;
  repostCount: number;
  likedByMe: boolean;
  repostedByMe: boolean;
}

interface AnnouncementsContextType {
  announcements: Announcement[];
  byUser: Map<string, Announcement[]>;
  loading: boolean;
  refresh: () => Promise<void>;
  createAnnouncement: (content: string, media: AnnouncementMedia[]) => Promise<void>;
  deleteAnnouncement: (id: string) => Promise<void>;
  toggleLike: (id: string) => Promise<void>;
  repostAnnouncement: (id: string) => Promise<void>;
  fetchComments: (id: string) => Promise<AnnouncementComment[]>;
  addComment: (id: string, content: string) => Promise<AnnouncementComment | null>;
  deleteComment: (commentId: string) => Promise<void>;
}

const Ctx = createContext<AnnouncementsContextType | null>(null);

export const useAnnouncements = () => {
  const ctx = useContext(Ctx);
  if (!ctx) throw new Error('useAnnouncements must be used within AnnouncementsProvider');
  return ctx;
};

export const AnnouncementsProvider: React.FC<{ children: React.ReactNode }> = ({ children }) => {
  const { isAuthenticated, user } = useAuth();
  const [announcements, setAnnouncements] = useState<Announcement[]>([]);
  const [loading, setLoading] = useState(true);

  const fetchAll = useCallback(async () => {
    setLoading(true);
    try { await supabase.rpc('purge_expired_announcements' as any); } catch {}
    const { data, error } = await supabase
      .from('announcements' as any)
      .select('*')
      .gt('expires_at', new Date().toISOString())
      .order('created_at', { ascending: false });
    if (error || !data) { setAnnouncements([]); setLoading(false); return; }

    const list = data as any[];
    const ids = list.map((a) => a.id);
    const userIds = Array.from(new Set([
      ...list.map((a) => a.user_id),
      ...list.map((a) => a.repost_of).filter(Boolean),
    ]));

    const [likesRes, commentsRes, repostsRes, profsRes, originalsRes] = await Promise.all([
      ids.length ? supabase.from('announcement_likes' as any).select('announcement_id, user_id').in('announcement_id', ids) : Promise.resolve({ data: [] as any[] }),
      ids.length ? supabase.from('announcement_comments' as any).select('announcement_id').in('announcement_id', ids) : Promise.resolve({ data: [] as any[] }),
      ids.length ? supabase.from('announcement_reposts' as any).select('announcement_id, user_id').in('announcement_id', ids) : Promise.resolve({ data: [] as any[] }),
      userIds.length ? supabase.from('profiles').select('user_id, name, avatar').in('user_id', userIds) : Promise.resolve({ data: [] as any[] }),
      list.some((a) => a.repost_of)
        ? supabase.from('announcements' as any).select('id, user_id').in('id', list.map((a) => a.repost_of).filter(Boolean))
        : Promise.resolve({ data: [] as any[] }),
    ]);
    const profilesMap = new Map<string, any>();
    (profsRes.data || []).forEach((p: any) => profilesMap.set(p.user_id, p));
    const originalsMap = new Map<string, string>();
    (originalsRes.data as any[] || []).forEach((o) => originalsMap.set(o.id, o.user_id));

    const likeCounts = new Map<string, number>();
    const likedByMe = new Set<string>();
    (likesRes.data as any[] || []).forEach((l) => {
      likeCounts.set(l.announcement_id, (likeCounts.get(l.announcement_id) || 0) + 1);
      if (user && l.user_id === user.id) likedByMe.add(l.announcement_id);
    });
    const commentCounts = new Map<string, number>();
    (commentsRes.data as any[] || []).forEach((c) => commentCounts.set(c.announcement_id, (commentCounts.get(c.announcement_id) || 0) + 1));
    const repostCounts = new Map<string, number>();
    const repostedByMe = new Set<string>();
    (repostsRes.data as any[] || []).forEach((r) => {
      repostCounts.set(r.announcement_id, (repostCounts.get(r.announcement_id) || 0) + 1);
      if (user && r.user_id === user.id) repostedByMe.add(r.announcement_id);
    });

    const enriched: Announcement[] = list.map((a) => {
      const originalAuthorId = a.repost_of ? originalsMap.get(a.repost_of) : undefined;
      return {
        ...a,
        media: Array.isArray(a.media) ? a.media : [],
        authorName: profilesMap.get(a.user_id)?.name || 'Usuário',
        authorAvatar: profilesMap.get(a.user_id)?.avatar || '',
        originalAuthorId,
        originalAuthorName: originalAuthorId ? profilesMap.get(originalAuthorId)?.name : undefined,
        likeCount: likeCounts.get(a.id) || 0,
        commentCount: commentCounts.get(a.id) || 0,
        repostCount: repostCounts.get(a.id) || 0,
        likedByMe: likedByMe.has(a.id),
        repostedByMe: repostedByMe.has(a.id),
      };
    });
    setAnnouncements(enriched);
    setLoading(false);
  }, [user]);

  useEffect(() => {
    if (!isAuthenticated) { setAnnouncements([]); setLoading(false); return; }
    fetchAll();
    const ch = supabase
      .channel('hw-announcements-realtime')
      .on('postgres_changes', { event: '*', schema: 'public', table: 'announcements' }, () => fetchAll())
      .on('postgres_changes', { event: '*', schema: 'public', table: 'announcement_likes' }, () => fetchAll())
      .on('postgres_changes', { event: '*', schema: 'public', table: 'announcement_reposts' }, () => fetchAll())
      .on('postgres_changes', { event: '*', schema: 'public', table: 'announcement_comments' }, () => fetchAll())
      .subscribe();
    return () => { supabase.removeChannel(ch); };
  }, [isAuthenticated, fetchAll]);

  const createAnnouncement = useCallback(async (content: string, media: AnnouncementMedia[]) => {
    if (!user) return;
    const tempId = `tmp-${crypto.randomUUID()}`;
    const now = new Date().toISOString();
    const optimistic: Announcement = {
      id: tempId, user_id: user.id, content, media,
      created_at: now,
      expires_at: new Date(Date.now() + 24 * 3600 * 1000).toISOString(),
      repost_of: null,
      authorName: 'Você', authorAvatar: '',
      likeCount: 0, commentCount: 0, repostCount: 0,
      likedByMe: false, repostedByMe: false,
    };
    setAnnouncements((arr) => [optimistic, ...arr]);
    const { data, error } = await supabase.from('announcements' as any)
      .insert({ user_id: user.id, content, media: media as any })
      .select('*').maybeSingle();
    if (error) {
      setAnnouncements((arr) => arr.filter((a) => a.id !== tempId));
      throw error;
    }
    const row = data as any;
    setAnnouncements((arr) => arr.map((a) => a.id === tempId ? { ...optimistic, id: row.id, created_at: row.created_at, expires_at: row.expires_at } : a));
  }, [user]);

  const deleteAnnouncement = useCallback(async (id: string) => {
    await supabase.from('announcements' as any).delete().eq('id', id);
    setAnnouncements((cur) => cur.filter((a) => a.id !== id));
  }, []);

  const toggleLike = useCallback(async (id: string) => {
    if (!user) return;
    const cur = announcements.find((a) => a.id === id);
    if (!cur) return;
    const wasLiked = cur.likedByMe;
    setAnnouncements((arr) => arr.map((a) => a.id === id ? { ...a, likedByMe: !wasLiked, likeCount: Math.max(0, a.likeCount + (wasLiked ? -1 : 1)) } : a));
    const { error } = wasLiked
      ? await supabase.from('announcement_likes' as any).delete().eq('announcement_id', id).eq('user_id', user.id)
      : await supabase.from('announcement_likes' as any).insert({ announcement_id: id, user_id: user.id });
    if (error) {
      setAnnouncements((arr) => arr.map((a) => a.id === id ? { ...a, likedByMe: wasLiked, likeCount: Math.max(0, a.likeCount + (wasLiked ? 1 : -1)) } : a));
    }
  }, [user, announcements]);

  const repostAnnouncement = useCallback(async (id: string) => {
    if (!user) return;
    const original = announcements.find((a) => a.id === id);
    if (!original) return;
    // Track repost
    await supabase.from('announcement_reposts' as any).insert({ announcement_id: id, user_id: user.id }).then(() => {}, () => {});
    // Create new announcement that points to original
    const { error } = await supabase.from('announcements' as any).insert({
      user_id: user.id,
      content: original.content,
      media: original.media as any,
      repost_of: original.repost_of || id,
    });
    if (error) throw error;
  }, [user, announcements]);

  const fetchComments = useCallback(async (id: string): Promise<AnnouncementComment[]> => {
    const { data } = await supabase.from('announcement_comments' as any)
      .select('*').eq('announcement_id', id).order('created_at', { ascending: true });
    const list = (data as any[]) || [];
    const uids = Array.from(new Set(list.map((c) => c.user_id)));
    const { data: profs } = uids.length
      ? await supabase.from('profiles').select('user_id, name, avatar').in('user_id', uids)
      : { data: [] as any[] };
    const m = new Map((profs || []).map((p: any) => [p.user_id, p]));
    return list.map((c) => ({
      ...c,
      authorName: m.get(c.user_id)?.name || 'Usuário',
      authorAvatar: m.get(c.user_id)?.avatar || '',
    }));
  }, []);

  const addComment = useCallback(async (id: string, content: string): Promise<AnnouncementComment | null> => {
    if (!user || !content.trim()) return null;
    // Optimistic count bump
    setAnnouncements((arr) => arr.map((a) => a.id === id ? { ...a, commentCount: a.commentCount + 1 } : a));
    const { data, error } = await supabase.from('announcement_comments' as any)
      .insert({ announcement_id: id, user_id: user.id, content: content.trim() })
      .select('*').maybeSingle();
    if (error || !data) {
      setAnnouncements((arr) => arr.map((a) => a.id === id ? { ...a, commentCount: Math.max(0, a.commentCount - 1) } : a));
      return null;
    }
    const row = data as any;
    return {
      ...row,
      authorName: 'Você',
      authorAvatar: '',
    } as AnnouncementComment;
  }, [user]);

  const deleteComment = useCallback(async (commentId: string) => {
    await supabase.from('announcement_comments' as any).delete().eq('id', commentId);
  }, []);

  const byUser = useMemo(() => {
    const m = new Map<string, Announcement[]>();
    announcements.forEach((a) => {
      const arr = m.get(a.user_id) || [];
      arr.push(a);
      m.set(a.user_id, arr);
    });
    m.forEach((arr) => arr.sort((x, y) => +new Date(x.created_at) - +new Date(y.created_at)));
    return m;
  }, [announcements]);

  return (
    <Ctx.Provider value={{ announcements, byUser, loading, refresh: fetchAll, createAnnouncement, deleteAnnouncement, toggleLike, repostAnnouncement, fetchComments, addComment, deleteComment }}>
      {children}
    </Ctx.Provider>
  );
};
