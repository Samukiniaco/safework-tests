import { useEffect, useState } from 'react';
import { supabase } from '@/integrations/supabase/client';

export type AppRole = 'admin' | 'moderator' | 'user';

export const useUserRoles = (userId?: string | null) => {
  const [roles, setRoles] = useState<AppRole[]>([]);
  const [loading, setLoading] = useState(true);

  useEffect(() => {
    let cancelled = false;
    if (!userId) {
      setRoles([]);
      setLoading(false);
      return;
    }
    setLoading(true);
    supabase
      .from('user_roles')
      .select('role')
      .eq('user_id', userId)
      .then(({ data }) => {
        if (cancelled) return;
        setRoles(((data || []).map((r: { role: AppRole }) => r.role)) as AppRole[]);
        setLoading(false);
      });
    return () => { cancelled = true; };
  }, [userId]);

  return {
    roles,
    loading,
    isAdmin: roles.includes('admin'),
    isModerator: roles.includes('moderator'),
    highestRole: roles.includes('admin') ? 'admin' : roles.includes('moderator') ? 'moderator' : 'user',
  };
};
