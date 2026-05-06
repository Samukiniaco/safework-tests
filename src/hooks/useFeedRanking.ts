import { useEffect, useState } from 'react';
import { supabase } from '@/integrations/supabase/client';

export interface RankedPost {
  id: string;
  score: number;
}

export const useFeedRanking = (userId: string | undefined, mode: 'for_you' | 'following') => {
  const [ranking, setRanking] = useState<RankedPost[]>([]);

  useEffect(() => {
    if (!userId) {
      setRanking([]);
      return;
    }
    let cancelled = false;
    const load = async () => {
      const { data, error } = await (supabase.rpc as any)('get_feed', {
        _user_id: userId,
        _mode: mode,
        _limit: 100,
      });
      if (cancelled) return;
      if (error || !data) {
        setRanking([]);
        return;
      }
      setRanking((data as any[]).map((r) => ({ id: r.id, score: Number(r.score) })));
    };
    load();
    // Re-rank periodically and when a post changes
    const channel = supabase
      .channel('feed-ranking')
      .on('postgres_changes', { event: '*', schema: 'public', table: 'posts' }, load)
      .on('postgres_changes', { event: '*', schema: 'public', table: 'follows' }, load)
      .on('postgres_changes', { event: '*', schema: 'public', table: 'post_likes' }, load)
      .subscribe();
    return () => {
      cancelled = true;
      supabase.removeChannel(channel);
    };
  }, [userId, mode]);

  return ranking;
};
