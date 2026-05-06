import React, { createContext, useContext, useEffect, useState, useCallback } from 'react';
import { supabase } from '@/integrations/supabase/client';
import { useAuth } from './AuthContext';
import { loadCache, saveCache, mergeNotifications, type CachedNotification } from '@/lib/notificationCache';

export interface Notification {
  id: string;
  type: 'like' | 'comment' | 'repost' | 'follow'
    | 'announcement_like' | 'announcement_comment' | 'announcement_repost'
    | 'post_from_following';
  actor_id: string;
  actorName: string;
  actorAvatar: string;
  post_id: string | null;
  comment_id: string | null;
  announcement_id?: string | null;
  read: boolean;
  created_at: string;
  message: string;
}

interface NotificationContextType {
  notifications: Notification[];
  unreadCount: number;
  loading: boolean;
  markAsRead: (id: string) => Promise<void>;
  markAllRead: () => Promise<void>;
  removeNotification: (id: string) => Promise<void>;
  refresh: () => Promise<void>;
}

const NotificationContext = createContext<NotificationContextType | null>(null);

export const useNotifications = () => {
  const ctx = useContext(NotificationContext);
  if (!ctx) throw new Error('useNotifications must be used within NotificationProvider');
  return ctx;
};

const messageFor = (type: Notification['type']) => {
  switch (type) {
    case 'like': return 'curtiu seu post';
    case 'comment': return 'comentou no seu post';
    case 'repost': return 'repostou seu post';
    case 'follow': return 'começou a seguir você';
    case 'announcement_like': return 'curtiu seu aviso';
    case 'announcement_comment': return 'comentou no seu aviso';
    case 'announcement_repost': return 'repostou seu aviso';
    case 'post_from_following': return 'publicou um novo post';
  }
};

export const NotificationProvider: React.FC<{ children: React.ReactNode }> = ({ children }) => {
  const { user, isAuthenticated } = useAuth();
  const [notifications, setNotifications] = useState<Notification[]>([]);
  const [loading, setLoading] = useState(true);

  const fetchAll = useCallback(async () => {
    if (!user) {
      setNotifications([]);
      setLoading(false);
      return;
    }
    const { data: notifs } = await supabase
      .from('notifications')
      .select('*')
      .eq('recipient_id', user.id)
      .order('created_at', { ascending: false })
      .limit(100);

    const actorIds = Array.from(new Set((notifs || []).map((n) => n.actor_id)));
    const { data: profiles } = actorIds.length
      ? await supabase.from('profiles').select('user_id, name, avatar').in('user_id', actorIds)
      : { data: [] as any[] };
    const profileMap = new Map((profiles || []).map((p: any) => [p.user_id, p]));

    const enriched: CachedNotification[] = (notifs || []).map((n: any) => ({
      id: n.id,
      type: n.type,
      actor_id: n.actor_id,
      actorName: profileMap.get(n.actor_id)?.name || 'Usuário',
      actorAvatar: profileMap.get(n.actor_id)?.avatar || '',
      post_id: n.post_id,
      comment_id: n.comment_id,
      announcement_id: n.announcement_id || null,
      read: n.read,
      created_at: n.created_at,
      message: messageFor(n.type),
    }));

    // Merge with local cache so old read notifications stay visible after Cloud purge.
    const cached = await loadCache(user.id);
    const merged = mergeNotifications(enriched, cached);
    setNotifications(merged as Notification[]);
    setLoading(false);
    saveCache(user.id, merged);
  }, [user]);

  useEffect(() => {
    if (!isAuthenticated || !user) {
      setNotifications([]);
      setLoading(false);
      return;
    }
    // Hydrate from cache immediately for instant render.
    let cancelled = false;
    loadCache(user.id).then((cached) => {
      if (cancelled) return;
      if (cached.length > 0) {
        setNotifications(cached as Notification[]);
        setLoading(false);
      }
    });
    fetchAll();

    const channel = supabase
      .channel('hw-notifications')
      .on('postgres_changes',
        { event: '*', schema: 'public', table: 'notifications', filter: `recipient_id=eq.${user.id}` },
        () => fetchAll()
      )
      .subscribe();

    return () => { cancelled = true; supabase.removeChannel(channel); };
  }, [isAuthenticated, user, fetchAll]);

  const unreadCount = notifications.filter(n => !n.read).length;

  const markAsRead = useCallback(async (id: string) => {
    await supabase.from('notifications').update({ read: true }).eq('id', id);
    setNotifications((prev) => {
      const next = prev.map((n) => n.id === id ? { ...n, read: true } : n);
      if (user) saveCache(user.id, next as CachedNotification[]);
      return next;
    });
  }, [user]);

  const markAllRead = useCallback(async () => {
    if (!user) return;
    await supabase.from('notifications').update({ read: true }).eq('recipient_id', user.id).eq('read', false);
    setNotifications((prev) => {
      const next = prev.map((n) => ({ ...n, read: true }));
      saveCache(user.id, next as CachedNotification[]);
      return next;
    });
  }, [user]);

  const removeNotification = useCallback(async (id: string) => {
    await supabase.from('notifications').delete().eq('id', id);
    setNotifications((prev) => {
      const next = prev.filter((n) => n.id !== id);
      if (user) saveCache(user.id, next as CachedNotification[]);
      return next;
    });
  }, [user]);

  return (
    <NotificationContext.Provider value={{ notifications, unreadCount, loading, markAsRead, markAllRead, removeNotification, refresh: fetchAll }}>
      {children}
    </NotificationContext.Provider>
  );
};
