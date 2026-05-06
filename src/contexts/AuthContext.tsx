import React, { createContext, useContext, useEffect, useState, useCallback } from 'react';
import { supabase } from '@/integrations/supabase/client';
import { lovable } from '@/integrations/lovable';
import type { Session, User } from '@supabase/supabase-js';
import { toast } from 'sonner';

export interface UserProfile {
  id: string;
  user_id: string;
  name: string;
  email: string;
  avatar: string;
  avatar_crop?: { zoom: number; offsetX: number; offsetY: number } | null;
  bio: string;
  company: string;
  cnpj: string;
  cnae: string;
  company_address: string;
  company_phone: string;
  role: string;
  followers: number;
  following: number;
  created_at: string;
  onboarding_completed: boolean;
}

interface RegisterPayload {
  name: string;
  email: string;
  password: string;
  role?: string;
  company?: string;
  cnpj?: string;
  cnae?: string;
  company_address?: string;
  company_phone?: string;
  bio?: string;
}

interface AuthContextType {
  user: User | null;
  session: Session | null;
  profile: UserProfile | null;
  isAuthenticated: boolean;
  loading: boolean;
  login: (email: string, password: string) => Promise<{ error?: string }>;
  loginWithGoogle: () => Promise<{ error?: string; redirected?: boolean }>;
  logout: () => Promise<void>;
  register: (data: RegisterPayload) => Promise<{ error?: string; needsConfirmation?: boolean }>;
  updateProfile: (data: Partial<UserProfile>) => Promise<{ error?: string }>;
  refreshProfile: () => Promise<void>;
}

const AuthContext = createContext<AuthContextType | null>(null);

export const useAuth = () => {
  const ctx = useContext(AuthContext);
  if (!ctx) throw new Error('useAuth must be used within AuthProvider');
  return ctx;
};

export const AuthProvider: React.FC<{ children: React.ReactNode }> = ({ children }) => {
  const [user, setUser] = useState<User | null>(null);
  const [session, setSession] = useState<Session | null>(null);
  const [profile, setProfile] = useState<UserProfile | null>(null);
  const [loading, setLoading] = useState(true);

  const loadProfile = useCallback(async (userId: string) => {
    const { data, error } = await supabase
      .from('profiles')
      .select('*')
      .eq('user_id', userId)
      .maybeSingle();
    if (error) {
      console.error('loadProfile error', error);
      return;
    }
    if (data) setProfile(data as unknown as UserProfile);
  }, []);

  // Hard ban gate: signs the user out if their account has been banned/suspended.
  const enforceBanGate = useCallback(async (userId: string) => {
    try {
      const { data } = await supabase
        .from('account_status')
        .select('banned, banned_until, can_post, suspension_reason')
        .eq('user_id', userId)
        .maybeSingle();
      if (!data) return false;
      const suspended = data.banned_until && new Date(data.banned_until).getTime() > Date.now();
      if (data.banned || suspended) {
        await supabase.auth.signOut();
        setProfile(null);
        toast.error(
          data.banned
            ? 'Sua conta foi banida.'
            : `Sua conta está suspensa até ${new Date(data.banned_until!).toLocaleString('pt-BR')}`,
        );
        return true;
      }
    } catch (e) {
      console.warn('ban gate failed', e);
    }
    return false;
  }, []);

  useEffect(() => {
    // Listener FIRST, then check session
    const { data: { subscription } } = supabase.auth.onAuthStateChange((event, newSession) => {
      setSession(newSession);
      setUser(newSession?.user ?? null);
      if (newSession?.user) {
        const uid = newSession.user.id;
        // Defer Supabase calls to avoid deadlocks
        setTimeout(async () => {
          const banned = await enforceBanGate(uid);
          if (!banned) loadProfile(uid);
        }, 0);
        if (event === 'SIGNED_IN') {
          // Record login event with IP/UA (best-effort, never blocks UI).
          // Multi-layer throttle to keep Cloud usage low:
          //   1) Per-tab guard (sessionStorage): never log twice in the same tab session.
          //   2) Per-browser guard (localStorage): skip if logged in last 24h on this device.
          //   3) DB-level guard: skip if any event for same (UA+IP) within last 24h.
          setTimeout(async () => {
            try {
              const uid = newSession.user.id;
              if (sessionStorage.getItem(`login_logged_${uid}`)) return;
              const lastLocal = localStorage.getItem(`login_last_${uid}`);
              if (lastLocal && Date.now() - Number(lastLocal) < 24 * 60 * 60 * 1000) {
                sessionStorage.setItem(`login_logged_${uid}`, '1');
                return;
              }
              const { data } = await supabase.functions.invoke('get-client-ip');
              const ip = data?.ip || null;
              const ua = data?.user_agent || navigator.userAgent || null;
              const since = new Date(Date.now() - 24 * 60 * 60 * 1000).toISOString();
              const { data: recent } = await supabase
                .from('login_events')
                .select('id')
                .eq('user_id', uid)
                .eq('ip', ip)
                .eq('user_agent', ua)
                .gte('created_at', since)
                .limit(1);
              if (!recent || recent.length === 0) {
                await supabase.from('login_events').insert({ user_id: uid, ip, user_agent: ua });
              }
              localStorage.setItem(`login_last_${uid}`, String(Date.now()));
              sessionStorage.setItem(`login_logged_${uid}`, '1');
            } catch (e) {
              console.warn('login_events insert failed', e);
            }
          }, 0);
        }
      } else {
        setProfile(null);
      }
    });

    supabase.auth.getSession().then(({ data: { session: existing } }) => {
      setSession(existing);
      setUser(existing?.user ?? null);
      if (existing?.user) {
        const uid = existing.user.id;
        enforceBanGate(uid).then((banned) => { if (!banned) loadProfile(uid); });
      }
      setLoading(false);
    });

    return () => subscription.unsubscribe();
  }, [loadProfile, enforceBanGate]);

  const login = useCallback(async (email: string, password: string) => {
    const { error } = await supabase.auth.signInWithPassword({ email, password });
    if (error) return { error: error.message };
    return {};
  }, []);

  const loginWithGoogle = useCallback(async () => {
    try {
      const result = await lovable.auth.signInWithOAuth('google', {
        redirect_uri: `${window.location.origin}/register?oauth=1`,
      });
      if ((result as any).error) {
        const err = (result as any).error;
        return { error: typeof err === 'string' ? err : err?.message || 'Erro no login com Google' };
      }
      if ((result as any).redirected) return { redirected: true };
      return {};
    } catch (e: any) {
      return { error: e?.message || 'Erro no login com Google' };
    }
  }, []);

  const register = useCallback(async (data: RegisterPayload) => {
    const redirectUrl = `${window.location.origin}/feed`;
    const { error, data: signupData } = await supabase.auth.signUp({
      email: data.email,
      password: data.password,
      options: {
        emailRedirectTo: redirectUrl,
        data: {
          name: data.name,
          role: data.role || '',
          company: data.company || '',
          cnpj: data.cnpj || '',
          cnae: data.cnae || '',
          company_address: data.company_address || '',
          company_phone: data.company_phone || '',
          bio: data.bio || '',
        },
      },
    });
    if (error) return { error: error.message };
    // If email confirmation is required, session will be null
    const needsConfirmation = !signupData.session;
    return { needsConfirmation };
  }, []);

  const logout = useCallback(async () => {
    await supabase.auth.signOut();
    setProfile(null);
  }, []);

  const updateProfile = useCallback(async (data: Partial<UserProfile>) => {
    if (!user) return { error: 'Not authenticated' };
    const { error } = await supabase
      .from('profiles')
      .update(data)
      .eq('user_id', user.id);
    if (error) return { error: error.message };
    await loadProfile(user.id);
    return {};
  }, [user, loadProfile]);

  const refreshProfile = useCallback(async () => {
    if (user) await loadProfile(user.id);
  }, [user, loadProfile]);

  return (
    <AuthContext.Provider
      value={{
        user,
        session,
        profile,
        isAuthenticated: !!user,
        loading,
        login,
        loginWithGoogle,
        logout,
        register,
        updateProfile,
        refreshProfile,
      }}
    >
      {children}
    </AuthContext.Provider>
  );
};
