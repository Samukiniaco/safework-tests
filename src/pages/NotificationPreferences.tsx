import React, { useEffect, useState } from 'react';
import { useNavigate } from 'react-router-dom';
import { ArrowLeft, Heart, MessageCircle, Repeat2, UserPlus, AtSign, Trash2, Moon, FilePlus } from 'lucide-react';
import { Switch } from '@/components/ui/switch';
import { Input } from '@/components/ui/input';
import { Label } from '@/components/ui/label';
import { Button } from '@/components/ui/button';
import BottomNav from '@/components/BottomNav';
import { supabase } from '@/integrations/supabase/client';
import { useAuth } from '@/contexts/AuthContext';
import { useNotifications } from '@/contexts/NotificationContext';
import { toast } from 'sonner';

interface Prefs {
  notify_likes: boolean;
  notify_comments: boolean;
  notify_reposts: boolean;
  notify_follows: boolean;
  notify_mentions: boolean;
  notify_following_posts: boolean;
  email_digest: boolean;
  quiet_hours_start: string | null;
  quiet_hours_end: string | null;
}

const DEFAULTS: Prefs = {
  notify_likes: true,
  notify_comments: true,
  notify_reposts: true,
  notify_follows: true,
  notify_mentions: true,
  notify_following_posts: true,
  email_digest: false,
  quiet_hours_start: '',
  quiet_hours_end: '',
};

const NotificationPreferences = () => {
  const navigate = useNavigate();
  const { user } = useAuth();
  const { notifications, refresh } = useNotifications();
  const [prefs, setPrefs] = useState<Prefs>(DEFAULTS);
  const [loading, setLoading] = useState(true);
  const [saving, setSaving] = useState(false);

  useEffect(() => {
    if (!user) return;
    supabase
      .from('notification_preferences')
      .select('*')
      .eq('user_id', user.id)
      .maybeSingle()
      .then(({ data }) => {
        if (data) setPrefs({ ...DEFAULTS, ...(data as any) });
        setLoading(false);
      });
  }, [user]);

  const update = (patch: Partial<Prefs>) => setPrefs((p) => ({ ...p, ...patch }));

  const save = async () => {
    if (!user) return;
    setSaving(true);
    const { error } = await supabase
      .from('notification_preferences')
      .upsert({ user_id: user.id, ...prefs });
    setSaving(false);
    if (error) return toast.error(error.message);
    toast.success('Preferências salvas');
  };

  const clearRead = async () => {
    if (!user) return;
    const ids = notifications.filter((n) => n.read).map((n) => n.id);
    if (ids.length === 0) return toast.info('Nada para limpar');
    const { error } = await supabase.from('notifications').delete().in('id', ids);
    if (error) return toast.error(error.message);
    toast.success(`${ids.length} notificação(ões) removida(s)`);
    refresh();
  };

  const toggles: { key: keyof Prefs; label: string; icon: any; desc: string }[] = [
    { key: 'notify_likes', label: 'Curtidas', icon: Heart, desc: 'Quando alguém curte seus posts' },
    { key: 'notify_comments', label: 'Comentários', icon: MessageCircle, desc: 'Quando comentam em seus posts' },
    { key: 'notify_reposts', label: 'Repostagens', icon: Repeat2, desc: 'Quando alguém reposta seu conteúdo' },
    { key: 'notify_follows', label: 'Novos seguidores', icon: UserPlus, desc: 'Quando alguém começa a te seguir' },
    { key: 'notify_mentions', label: 'Menções', icon: AtSign, desc: 'Quando você é mencionado' },
    { key: 'notify_following_posts', label: 'Posts de quem você segue', icon: FilePlus, desc: 'Avisa quando alguém que você segue publica' },
  ];

  return (
    <div className="min-h-screen bg-background pb-20">
      <header className="sticky top-0 bg-card border-b border-border z-40 px-4 h-14 flex items-center justify-between">
        <div className="flex items-center gap-3">
          <button onClick={() => navigate(-1)} className="text-muted-foreground hover:text-foreground">
            <ArrowLeft className="w-5 h-5" />
          </button>
          <h1 className="font-display font-semibold text-foreground">Preferências de notificação</h1>
        </div>
        <Button size="sm" onClick={save} disabled={saving || loading}>{saving ? 'Salvando...' : 'Salvar'}</Button>
      </header>

      <div className="max-w-lg mx-auto p-4 space-y-6">
        {loading ? (
          <p className="text-sm text-muted-foreground text-center py-8">Carregando...</p>
        ) : (
          <>
            <section>
              <h2 className="text-xs font-semibold text-muted-foreground uppercase tracking-wider mb-2">Tipos de notificação</h2>
              <div className="bg-card border border-border rounded-xl divide-y divide-border">
                {toggles.map(({ key, label, icon: Icon, desc }) => (
                  <div key={key} className="flex items-center justify-between gap-3 px-4 py-3">
                    <div className="flex items-start gap-3 min-w-0">
                      <Icon className="w-5 h-5 text-muted-foreground shrink-0 mt-0.5" />
                      <div className="min-w-0">
                        <p className="text-sm text-foreground">{label}</p>
                        <p className="text-xs text-muted-foreground">{desc}</p>
                      </div>
                    </div>
                    <Switch
                      checked={!!(prefs as any)[key]}
                      onCheckedChange={(v) => update({ [key]: v } as any)}
                    />
                  </div>
                ))}
              </div>
            </section>

            <section>
              <h2 className="text-xs font-semibold text-muted-foreground uppercase tracking-wider mb-2 flex items-center gap-1.5">
                <Moon className="w-3.5 h-3.5" /> Horário silencioso
              </h2>
              <div className="bg-card border border-border rounded-xl p-4 grid grid-cols-2 gap-3">
                <div className="space-y-1">
                  <Label className="text-xs">Início</Label>
                  <Input
                    type="time"
                    value={prefs.quiet_hours_start || ''}
                    onChange={(e) => update({ quiet_hours_start: e.target.value || null })}
                  />
                </div>
                <div className="space-y-1">
                  <Label className="text-xs">Fim</Label>
                  <Input
                    type="time"
                    value={prefs.quiet_hours_end || ''}
                    onChange={(e) => update({ quiet_hours_end: e.target.value || null })}
                  />
                </div>
              </div>
              <p className="text-[11px] text-muted-foreground mt-1.5">
                Notificações ainda chegam, mas ficam silenciosas neste intervalo.
              </p>
            </section>

            <section>
              <h2 className="text-xs font-semibold text-muted-foreground uppercase tracking-wider mb-2">Limpeza</h2>
              <div className="bg-card border border-border rounded-xl p-4 space-y-2">
                <p className="text-xs text-muted-foreground">
                  Notificações lidas há mais de 30 dias são apagadas automaticamente da nuvem para
                  liberar espaço. Você pode também limpar manualmente todas as lidas agora.
                </p>
                <Button variant="outline" size="sm" onClick={clearRead} className="w-full">
                  <Trash2 className="w-3.5 h-3.5 mr-1.5" /> Apagar notificações lidas
                </Button>
              </div>
            </section>
          </>
        )}
      </div>
      <BottomNav />
    </div>
  );
};

export default NotificationPreferences;