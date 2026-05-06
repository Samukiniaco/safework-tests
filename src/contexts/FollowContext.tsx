import React, { createContext, useContext, useEffect, useState, useCallback } from 'react';
import { supabase } from '@/integrations/supabase/client';
import { useAuth } from './AuthContext';

interface FollowContextType {
  followingIds: Set<string>;
  loading: boolean;
  isFollowing: (userId: string) => boolean;
  toggleFollow: (userId: string) => Promise<void>;
  getFollowers: (userId: string) => Promise<Array<{ user_id: string; name: string; avatar: string; role: string }>>;
  getFollowing: (userId: string) => Promise<Array<{ user_id: string; name: string; avatar: string; role: string }>>;
  refresh: () => Promise<void>;
}

const FollowContext = createContext<FollowContextType | null>(null);

export const useFollows = () => {
  const ctx = useContext(FollowContext);
  if (!ctx) throw new Error('useFollows must be used within FollowProvider');
  return ctx;
};

export const FollowProvider: React.FC<{ children: React.ReactNode }> = ({ children }) => {
  const { user, isAuthenticated } = useAuth();
  const [followingIds, setFollowingIds] = useState<Set<string>>(new Set());
  const [loading, setLoading] = useState(true);

  const fetchMyFollows = useCallback(async () => {
    if (!user) {
      setFollowingIds(new Set());
      setLoading(false);
      return;
    }
    const { data } = await supabase.from('follows').select('following_id').eq('follower_id', user.id);
    setFollowingIds(new Set((data || []).map((f) => f.following_id)));
    setLoading(false);
  }, [user]);

  useEffect(() => {
    if (!isAuthenticated) {
      setFollowingIds(new Set());
      setLoading(false);
      return;
    }
    fetchMyFollows();
    const channel = supabase
      .channel('hw-follows')
      .on('postgres_changes', { event: '*', schema: 'public', table: 'follows' }, () => fetchMyFollows())
      .subscribe();
    return () => { supabase.removeChannel(channel); };
  }, [isAuthenticated, fetchMyFollows]);

  const isFollowing = useCallback((userId: string) => followingIds.has(userId), [followingIds]);

  const toggleFollow = useCallback(async (userId: string) => {
    if (!user || user.id === userId) return;
    if (followingIds.has(userId)) {
      await supabase.from('follows').delete().eq('follower_id', user.id).eq('following_id', userId);
      setFollowingIds((prev) => { const n = new Set(prev); n.delete(userId); return n; });
    } else {
      await supabase.from('follows').insert({ follower_id: user.id, following_id: userId });
      setFollowingIds((prev) => new Set(prev).add(userId));
    }
  }, [user, followingIds]);

  const getFollowers = useCallback(async (userId: string) => {
    const { data: rows } = await supabase.from('follows').select('follower_id').eq('following_id', userId);
    const ids = (rows || []).map((r) => r.follower_id);
    if (!ids.length) return [];
    const { data: profiles } = await supabase
      .from('profiles')
      .select('user_id, name, avatar, role')
      .in('user_id', ids);
    return (profiles || []) as any;
  }, []);

  const getFollowing = useCallback(async (userId: string) => {
    const { data: rows } = await supabase.from('follows').select('following_id').eq('follower_id', userId);
    const ids = (rows || []).map((r) => r.following_id);
    if (!ids.length) return [];
    const { data: profiles } = await supabase
      .from('profiles')
      .select('user_id, name, avatar, role')
      .in('user_id', ids);
    return (profiles || []) as any;
  }, []);

  return (
    <FollowContext.Provider value={{ followingIds, loading, isFollowing, toggleFollow, getFollowers, getFollowing, refresh: fetchMyFollows }}>
      {children}
    </FollowContext.Provider>
  );
};
