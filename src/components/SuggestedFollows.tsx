import React, { useEffect, useMemo, useState } from 'react';
import { useNavigate } from 'react-router-dom';
import { supabase } from '@/integrations/supabase/client';
import { useAuth } from '@/contexts/AuthContext';
import { useFollows } from '@/contexts/FollowContext';
import { Button } from '@/components/ui/button';
import { UserPlus, Sparkles } from 'lucide-react';
import { CURATED_SUGGESTION_NAMES, shuffleWithSeed } from '@/lib/suggestionPool';

interface Suggestion {
  user_id: string;
  name: string;
  avatar: string;
  role: string;
  reason: string;
  followers: number;
}

interface Props {
  variant?: 'inline' | 'sidebar';
  seed?: string;
  limit?: number;
}

const Avatar = ({ name, avatar }: { name: string; avatar?: string }) => {
  if (avatar) return <img src={avatar} alt={name} className="w-10 h-10 rounded-full object-cover ring-1 ring-primary/20" />;
  return (
    <div className="w-10 h-10 rounded-full bg-primary/15 text-primary flex items-center justify-center font-semibold ring-1 ring-primary/20">
      {(name || '?').charAt(0).toUpperCase()}
    </div>
  );
};

const SuggestedFollows: React.FC<Props> = ({ variant = 'inline', seed = 'default', limit = 3 }) => {
  const { user } = useAuth();
  const { followingIds, isFollowing, toggleFollow } = useFollows();
  const navigate = useNavigate();
  const [pool, setPool] = useState<Suggestion[]>([]);

  useEffect(() => {
    let cancelled = false;
    const load = async () => {
      if (!user) return;
      // 1) Top profiles by followers (excluding self & already followed)
      const { data: top } = await supabase
        .from('profiles')
        .select('user_id, name, avatar, role, followers')
        .order('followers', { ascending: false })
        .limit(40);

      const followingArr = Array.from(followingIds);
      const baseTop: Suggestion[] = (top || [])
        .filter((p: any) => p.user_id !== user.id && !followingIds.has(p.user_id) && (p.name || '').trim().length > 0)
        .map((p: any) => {
          const curated = CURATED_SUGGESTION_NAMES.includes(p.name);
          return {
            user_id: p.user_id,
            name: p.name,
            avatar: p.avatar || '',
            role: p.role || '',
            followers: p.followers || 0,
            reason: curated ? 'Conhecido em SST' : 'Sugerido para você',
          };
        });

      // 2) "Because you follow X" — second-degree connections
      let secondDegree: Suggestion[] = [];
      if (followingArr.length > 0) {
        const sourceIds = shuffleWithSeed(followingArr, seed + ':src').slice(0, 3);
        const { data: hops } = await supabase
          .from('follows')
          .select('follower_id, following_id')
          .in('follower_id', sourceIds);

        const reasonMap = new Map<string, string>(); // candidate -> sourceId
        (hops || []).forEach((h: any) => {
          if (
            h.following_id !== user.id &&
            !followingIds.has(h.following_id) &&
            !reasonMap.has(h.following_id)
          ) {
            reasonMap.set(h.following_id, h.follower_id);
          }
        });
        const candidateIds = Array.from(reasonMap.keys());
        if (candidateIds.length > 0) {
          const { data: profs } = await supabase
            .from('profiles')
            .select('user_id, name, avatar, role, followers')
            .in('user_id', candidateIds);
          const sourceProfs = await supabase
            .from('profiles')
            .select('user_id, name')
            .in('user_id', sourceIds);
          const sourceNameMap = new Map<string, string>(
            ((sourceProfs.data as any[]) || []).map((p) => [p.user_id, p.name]),
          );
          secondDegree = ((profs as any[]) || [])
            .filter((p) => (p.name || '').trim().length > 0)
            .map((p: any) => ({
              user_id: p.user_id,
              name: p.name,
              avatar: p.avatar || '',
              role: p.role || '',
              followers: p.followers || 0,
              reason: `Porque você segue ${sourceNameMap.get(reasonMap.get(p.user_id) || '') || 'um perfil seguido'}`,
            }));
        }
      }

      const merged = new Map<string, Suggestion>();
      [...secondDegree, ...baseTop].forEach((s) => {
        if (!merged.has(s.user_id)) merged.set(s.user_id, s);
      });
      if (!cancelled) setPool(Array.from(merged.values()));
    };
    load();
    return () => {
      cancelled = true;
    };
  }, [user, followingIds, seed]);

  const items = useMemo(() => shuffleWithSeed(pool, seed).slice(0, limit), [pool, seed, limit]);

  if (!user || items.length === 0) return null;

  const isSidebar = variant === 'sidebar';

  return (
    <div
      className={`bg-card border border-primary/15 rounded-xl p-4 shadow-[0_1px_0_0_hsl(var(--primary)/0.06)] ${
        isSidebar ? '' : 'lg:hidden'
      }`}
    >
      <div className="flex items-center gap-2 mb-3">
        <Sparkles className="w-4 h-4 text-primary" />
        <h3 className="text-sm font-semibold text-foreground">Sugestões para você</h3>
      </div>
      <div className="space-y-3">
        {items.map((s) => {
          const following = isFollowing(s.user_id);
          return (
            <div key={s.user_id} className="flex items-center gap-3">
              <button onClick={() => navigate(`/user/${s.user_id}`)} aria-label={s.name}>
                <Avatar name={s.name} avatar={s.avatar} />
              </button>
              <div className="flex-1 min-w-0">
                <button
                  onClick={() => navigate(`/user/${s.user_id}`)}
                  className="text-sm font-medium text-foreground hover:underline truncate block max-w-full text-left"
                >
                  {s.name}
                </button>
                <p className="text-[11px] text-muted-foreground truncate">{s.reason}</p>
              </div>
              <Button
                size="sm"
                variant={following ? 'outline' : 'default'}
                onClick={() => toggleFollow(s.user_id)}
                className="h-8 gap-1 shrink-0"
              >
                <UserPlus className="w-3 h-3" />
                {following ? 'Seguindo' : 'Seguir'}
              </Button>
            </div>
          );
        })}
      </div>
    </div>
  );
};

export default SuggestedFollows;