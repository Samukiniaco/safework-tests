import React, { useEffect, useState, useCallback } from 'react';
import { useNavigate } from 'react-router-dom';
import AppHeader from '@/components/AppHeader';
import BottomNav from '@/components/BottomNav';
import { useAuth } from '@/contexts/AuthContext';
import { useUserRoles } from '@/hooks/useUserRole';
import { supabase } from '@/integrations/supabase/client';
import { Button } from '@/components/ui/button';
import { Input } from '@/components/ui/input';
import { Tabs, TabsContent, TabsList, TabsTrigger } from '@/components/ui/tabs';
import { Badge } from '@/components/ui/badge';
import { ShieldAlert, Ban, UserMinus, Check, Trash2, ArrowLeft, ExternalLink } from 'lucide-react';
import {
  Dialog, DialogContent, DialogDescription, DialogFooter, DialogHeader, DialogTitle,
} from '@/components/ui/dialog';
import { Label } from '@/components/ui/label';
import { Textarea } from '@/components/ui/textarea';
import {
  Select, SelectContent, SelectItem, SelectTrigger, SelectValue,
} from '@/components/ui/select';
import { toast } from 'sonner';
import { formatDistanceToNow } from 'date-fns';
import { ptBR } from 'date-fns/locale';

interface ReportRow {
  id: string;
  reporter_id: string;
  target_type: string;
  target_id: string;
  reason: string;
  details: string | null;
  status: string;
  created_at: string;
}

interface AccountRow {
  user_id: string;
  banned: boolean;
  can_post: boolean;
  suspension_reason: string | null;
  updated_at: string;
}

interface AuditRow {
  id: string;
  actor_id: string;
  action: string;
  target_type: string | null;
  target_id: string | null;
  metadata: any;
  created_at: string;
}

interface IpBan {
  ip: string;
  reason: string | null;
  created_at: string;
}

interface ProfileLite {
  user_id: string;
  name: string;
  email: string;
  avatar: string;
}

type RoleMap = Record<string, ('admin' | 'moderator' | 'user')[]>;

const Admin = () => {
  const navigate = useNavigate();
  const { user } = useAuth();
  const { isAdmin, isModerator, loading } = useUserRoles(user?.id);

  const [reports, setReports] = useState<ReportRow[]>([]);
  const [accounts, setAccounts] = useState<AccountRow[]>([]);
  const [audit, setAudit] = useState<AuditRow[]>([]);
  const [ipBans, setIpBans] = useState<IpBan[]>([]);
  const [profiles, setProfiles] = useState<Record<string, ProfileLite>>({});
  const [rolesByUser, setRolesByUser] = useState<RoleMap>({});
  const [search, setSearch] = useState('');
  const [newIp, setNewIp] = useState('');
  const [newIpReason, setNewIpReason] = useState('');

  // Moderation action dialog
  const [actionDialog, setActionDialog] = useState<null | {
    type: 'ban' | 'suspend';
    userId: string;
    userName: string;
  }>(null);
  const [actionReason, setActionReason] = useState('');
  const [actionDuration, setActionDuration] = useState<'1d' | '7d' | '30d' | 'permanent'>('7d');
  const [actionBusy, setActionBusy] = useState(false);

  const isStaff = isAdmin || isModerator;

  const loadAll = useCallback(async () => {
    const [r, a, au, ip] = await Promise.all([
      supabase.from('reports').select('*').order('created_at', { ascending: false }).limit(100),
      supabase.from('account_status').select('*').order('updated_at', { ascending: false }).limit(100),
      isAdmin
        ? supabase.from('admin_audit_log').select('*').order('created_at', { ascending: false }).limit(100)
        : Promise.resolve({ data: [] as AuditRow[] } as any),
      isAdmin
        ? supabase.from('ip_bans').select('*').order('created_at', { ascending: false })
        : Promise.resolve({ data: [] as IpBan[] } as any),
    ]);
    const reportsData = (r.data || []) as ReportRow[];
    const accountsData = (a.data || []) as AccountRow[];
    setReports(reportsData);
    setAccounts(accountsData);
    setAudit((au.data || []) as AuditRow[]);
    setIpBans((ip.data || []) as IpBan[]);

    // Load referenced profiles
    const ids = new Set<string>();
    reportsData.forEach((row) => { ids.add(row.reporter_id); if (row.target_type === 'profile') ids.add(row.target_id); });
    accountsData.forEach((row) => ids.add(row.user_id));
    if (ids.size > 0) {
      const { data: profs } = await supabase
        .from('profiles')
        .select('user_id, name, email, avatar')
        .in('user_id', Array.from(ids));
      const map: Record<string, ProfileLite> = {};
      (profs || []).forEach((p) => { map[p.user_id] = p as ProfileLite; });
      setProfiles(map);

      const { data: roleRows } = await supabase
        .from('user_roles')
        .select('user_id, role')
        .in('user_id', Array.from(ids));
      const rmap: RoleMap = {};
      (roleRows || []).forEach((r: any) => {
        (rmap[r.user_id] = rmap[r.user_id] || []).push(r.role);
      });
      setRolesByUser(rmap);
    }
  }, [isAdmin]);

  useEffect(() => {
    if (!loading && isStaff) loadAll();
  }, [loading, isStaff, loadAll]);

  if (loading) {
    return (
      <div className="min-h-screen flex items-center justify-center bg-background">
        <p className="text-sm text-muted-foreground">Verificando permissões...</p>
      </div>
    );
  }

  if (!isStaff) {
    return (
      <div className="min-h-screen bg-background pb-20">
        <AppHeader title="Acesso restrito" showBack />
        <div className="max-w-md mx-auto p-8 text-center">
          <ShieldAlert className="w-12 h-12 text-muted-foreground mx-auto mb-3" />
          <h2 className="font-display font-semibold text-foreground mb-1">Área administrativa</h2>
          <p className="text-sm text-muted-foreground mb-4">Você não tem permissão para acessar esta área.</p>
          <Button onClick={() => navigate('/feed')}><ArrowLeft className="w-4 h-4 mr-1" /> Voltar ao feed</Button>
        </div>
        <BottomNav />
      </div>
    );
  }

  const updateReport = async (id: string, status: string) => {
    const { error } = await supabase
      .from('reports')
      .update({ status, reviewed_by: user?.id, reviewed_at: new Date().toISOString() })
      .eq('id', id);
    if (error) return toast.error(error.message);
    await supabase.rpc('log_admin_action', {
      _action: `report_${status}`,
      _target_type: 'report',
      _target_id: id,
    });
    toast.success('Denúncia atualizada');
    loadAll();
  };

  const setAccountFlag = async (userId: string, patch: Partial<AccountRow>, action: string) => {
    const { error } = await supabase.from('account_status').upsert({ user_id: userId, ...patch });
    if (error) {
      // Friendly translation of trigger errors
      const friendly = /banir a si|suspender a si|self-ban|moderar uma conta de admin/i.test(error.message)
        ? 'Ação não permitida: você não pode moderar essa conta.'
        : error.message;
      return toast.error(friendly);
    }
    await supabase.rpc('log_admin_action', { _action: action, _target_type: 'profile', _target_id: userId });
    toast.success('Conta atualizada');
    loadAll();
  };

  const submitModeration = async () => {
    if (!actionDialog) return;
    if (!actionReason.trim()) {
      toast.error('Informe o motivo');
      return;
    }
    setActionBusy(true);
    const { type, userId } = actionDialog;
    let banned_until: string | null = null;
    if (type === 'ban' && actionDuration !== 'permanent') {
      const days = actionDuration === '1d' ? 1 : actionDuration === '7d' ? 7 : 30;
      banned_until = new Date(Date.now() + days * 24 * 60 * 60 * 1000).toISOString();
    }
    const patch: Partial<AccountRow> & { banned_until?: string | null } =
      type === 'ban'
        ? { banned: true, can_post: false, suspension_reason: actionReason.trim(), banned_until }
        : { can_post: false, suspension_reason: actionReason.trim() };
    const { error } = await supabase.from('account_status').upsert({ user_id: userId, ...patch });
    setActionBusy(false);
    if (error) {
      const friendly = /banir a si|suspender a si|self-ban|moderar uma conta de admin/i.test(error.message)
        ? 'Ação não permitida: você não pode moderar essa conta.'
        : error.message;
      return toast.error(friendly);
    }
    await supabase.rpc('log_admin_action', {
      _action: type === 'ban' ? 'ban_account' : 'suspend_posting',
      _target_type: 'profile',
      _target_id: userId,
      _metadata: { reason: actionReason.trim(), duration: type === 'ban' ? actionDuration : 'indefinido' } as any,
    });
    toast.success(type === 'ban' ? 'Usuário banido' : 'Usuário suspenso');
    setActionDialog(null);
    setActionReason('');
    setActionDuration('7d');
    loadAll();
  };

  const adminDeletePost = async (postId: string) => {
    const { error } = await supabase.from('posts').delete().eq('id', postId);
    if (error) return toast.error(error.message);
    await supabase.rpc('log_admin_action', {
      _action: 'post_deleted_admin', _target_type: 'post', _target_id: postId,
    });
    toast.success('Post removido');
    loadAll();
  };

  const addIpBan = async () => {
    if (!newIp.trim() || !user) return;
    const { error } = await supabase.from('ip_bans').insert({
      ip: newIp.trim(),
      reason: newIpReason.trim() || null,
      banned_by: user.id,
    });
    if (error) return toast.error(error.message);
    await supabase.rpc('log_admin_action', { _action: 'ip_ban', _target_type: 'ip', _target_id: newIp.trim() });
    toast.success('IP bloqueado');
    setNewIp(''); setNewIpReason('');
    loadAll();
  };

  const removeIpBan = async (ip: string) => {
    const { error } = await supabase.from('ip_bans').delete().eq('ip', ip);
    if (error) return toast.error(error.message);
    await supabase.rpc('log_admin_action', { _action: 'ip_unban', _target_type: 'ip', _target_id: ip });
    toast.success('IP desbloqueado');
    loadAll();
  };

  const filteredAccounts = accounts.filter((a) => {
    if (!search.trim()) return true;
    const p = profiles[a.user_id];
    const q = search.toLowerCase();
    return p?.name?.toLowerCase().includes(q) || p?.email?.toLowerCase().includes(q) || a.user_id.includes(q);
  });

  return (
    <div className="min-h-screen bg-background pb-20">
      <AppHeader title="Painel administrativo" showBack />
      <div className="max-w-3xl mx-auto p-4">
        <Tabs defaultValue="reports" className="w-full">
          <TabsList className="grid grid-cols-4 w-full">
            <TabsTrigger value="reports">Denúncias</TabsTrigger>
            <TabsTrigger value="accounts">Contas</TabsTrigger>
            <TabsTrigger value="ips" disabled={!isAdmin}>IPs</TabsTrigger>
            <TabsTrigger value="audit" disabled={!isAdmin}>Auditoria</TabsTrigger>
          </TabsList>

          {/* REPORTS */}
          <TabsContent value="reports" className="space-y-2 mt-4">
            {reports.length === 0 && (
              <p className="text-sm text-muted-foreground text-center py-8">Nenhuma denúncia registrada.</p>
            )}
            {reports.map((r) => (
              <div key={r.id} className="bg-card border border-border rounded-lg p-3">
                <div className="flex items-start justify-between gap-2">
                  <div className="min-w-0 flex-1">
                    <div className="flex items-center gap-2 flex-wrap">
                      <Badge variant={r.status === 'pending' ? 'destructive' : 'secondary'}>{r.status}</Badge>
                      <Badge variant="outline">{r.target_type}</Badge>
                      <span className="text-xs text-muted-foreground">
                        {formatDistanceToNow(new Date(r.created_at), { locale: ptBR, addSuffix: true })}
                      </span>
                    </div>
                    <p className="text-sm text-foreground mt-1"><strong>Motivo:</strong> {r.reason}</p>
                    {r.details && <p className="text-xs text-muted-foreground mt-1">{r.details}</p>}
                    <p className="text-[11px] text-muted-foreground mt-1">
                      Por: {profiles[r.reporter_id]?.name || r.reporter_id.slice(0, 8)} · Alvo: <code className="font-mono">{r.target_id.slice(0, 8)}</code>
                    </p>
                    {r.target_type === 'post' && (
                      <div className="flex gap-2 mt-2">
                        <Button size="sm" variant="outline" onClick={() => navigate(`/post/${r.target_id}`)}>
                          <ExternalLink className="w-3 h-3 mr-1" /> Ver post
                        </Button>
                        <Button size="sm" variant="destructive" onClick={() => adminDeletePost(r.target_id)}>
                          <Trash2 className="w-3 h-3 mr-1" /> Apagar post
                        </Button>
                      </div>
                    )}
                  </div>
                  {r.status === 'pending' && (
                    <div className="flex flex-col gap-1">
                      <Button size="sm" variant="outline" onClick={() => updateReport(r.id, 'dismissed')}>
                        Descartar
                      </Button>
                      <Button size="sm" onClick={() => updateReport(r.id, 'actioned')}>
                        <Check className="w-3 h-3 mr-1" /> Concluir
                      </Button>
                    </div>
                  )}
                </div>
              </div>
            ))}
          </TabsContent>

          {/* ACCOUNTS */}
          <TabsContent value="accounts" className="space-y-2 mt-4">
            <Input placeholder="Buscar por nome, email ou ID..." value={search} onChange={(e) => setSearch(e.target.value)} />
            {filteredAccounts.length === 0 && (
              <p className="text-sm text-muted-foreground text-center py-8">Nenhum status de conta encontrado.</p>
            )}
            {filteredAccounts.map((a) => {
              const p = profiles[a.user_id];
              const targetRoles = rolesByUser[a.user_id] || [];
              const targetIsAdmin = targetRoles.includes('admin');
              const targetIsMod = targetRoles.includes('moderator');
              const isSelf = a.user_id === user?.id;
              // Only admins can act on moderators; nobody on admins; nobody on themselves.
              const canModerate =
                !isSelf &&
                !targetIsAdmin &&
                (!targetIsMod || isAdmin);
              return (
                <div key={a.user_id} className="bg-card border border-border rounded-lg p-3 flex items-start justify-between gap-2">
                  <div className="min-w-0 flex-1">
                    <p className="text-sm font-medium text-foreground truncate">{p?.name || a.user_id.slice(0, 8)}</p>
                    <p className="text-xs text-muted-foreground truncate">{p?.email}</p>
                    <div className="flex gap-1.5 mt-1.5 flex-wrap">
                      {targetIsAdmin && <Badge variant="outline">ADMIN</Badge>}
                      {targetIsMod && !targetIsAdmin && <Badge variant="outline">MOD</Badge>}
                      {isSelf && <Badge variant="outline">Você</Badge>}
                      {a.banned && <Badge variant="destructive">Banido</Badge>}
                      {!a.can_post && !a.banned && <Badge variant="secondary">Sem postar</Badge>}
                      {a.banned === false && a.can_post && <Badge variant="outline">Ativo</Badge>}
                    </div>
                  </div>
                  {!canModerate ? (
                    <span className="text-[11px] text-muted-foreground italic shrink-0 self-center">
                      Protegido
                    </span>
                  ) : (
                  <div className="flex flex-col gap-1 shrink-0">
                    {a.banned ? (
                      <Button size="sm" variant="outline" onClick={() => setAccountFlag(a.user_id, { banned: false, can_post: true, suspension_reason: null }, 'unban_account')}>
                        Desbanir
                      </Button>
                    ) : (
                      <Button size="sm" variant="destructive" onClick={() => {
                        setActionDialog({ type: 'ban', userId: a.user_id, userName: p?.name || a.user_id.slice(0, 8) });
                        setActionReason(''); setActionDuration('7d');
                      }}>
                        <Ban className="w-3 h-3 mr-1" /> Banir
                      </Button>
                    )}
                    {a.can_post ? (
                      <Button size="sm" variant="outline" onClick={() => {
                        setActionDialog({ type: 'suspend', userId: a.user_id, userName: p?.name || a.user_id.slice(0, 8) });
                        setActionReason('');
                      }}>
                        <UserMinus className="w-3 h-3 mr-1" /> Suspender
                      </Button>
                    ) : (
                      <Button size="sm" variant="outline" onClick={() => setAccountFlag(a.user_id, { can_post: true, suspension_reason: null }, 'restore_posting')}>
                        Restaurar
                      </Button>
                    )}
                  </div>
                  )}
                </div>
              );
            })}
          </TabsContent>

          {/* IP BANS */}
          <TabsContent value="ips" className="space-y-2 mt-4">
            <div className="bg-card border border-border rounded-lg p-3 space-y-2">
              <p className="text-sm font-medium text-foreground">Adicionar IP banido</p>
              <Input placeholder="IP (ex: 192.168.0.1)" value={newIp} onChange={(e) => setNewIp(e.target.value)} />
              <Input placeholder="Motivo (opcional)" value={newIpReason} onChange={(e) => setNewIpReason(e.target.value)} />
              <Button onClick={addIpBan} disabled={!newIp.trim()}><Ban className="w-4 h-4 mr-1" /> Bloquear IP</Button>
            </div>
            {ipBans.map((b) => (
              <div key={b.ip} className="bg-card border border-border rounded-lg p-3 flex items-center justify-between gap-2">
                <div>
                  <p className="text-sm font-mono text-foreground">{b.ip}</p>
                  <p className="text-xs text-muted-foreground">{b.reason || 'Sem motivo registrado'}</p>
                </div>
                <Button size="sm" variant="outline" onClick={() => removeIpBan(b.ip)}>
                  <Trash2 className="w-3 h-3 mr-1" /> Remover
                </Button>
              </div>
            ))}
          </TabsContent>

          {/* AUDIT LOG */}
          <TabsContent value="audit" className="space-y-1 mt-4">
            {audit.length === 0 && (
              <p className="text-sm text-muted-foreground text-center py-8">Nenhuma ação registrada ainda.</p>
            )}
            {audit.map((row) => (
              <div key={row.id} className="bg-card border border-border rounded-lg p-3 text-xs">
                <div className="flex items-center justify-between">
                  <span className="font-mono text-foreground">{row.action}</span>
                  <span className="text-muted-foreground">
                    {formatDistanceToNow(new Date(row.created_at), { locale: ptBR, addSuffix: true })}
                  </span>
                </div>
                <p className="text-muted-foreground mt-0.5">
                  Ator: {profiles[row.actor_id]?.name || row.actor_id.slice(0, 8)}
                  {row.target_type ? ` · Alvo: ${row.target_type} ${row.target_id?.slice(0, 8)}` : ''}
                </p>
              </div>
            ))}
          </TabsContent>
        </Tabs>
      </div>
      <BottomNav />

      <Dialog open={!!actionDialog} onOpenChange={(v) => !v && setActionDialog(null)}>
        <DialogContent className="max-w-sm">
          <DialogHeader>
            <DialogTitle>
              {actionDialog?.type === 'ban' ? 'Banir usuário' : 'Suspender interações'}
            </DialogTitle>
            <DialogDescription>
              {actionDialog?.type === 'ban'
                ? `Bloquear o login de ${actionDialog?.userName}.`
                : `Impedir ${actionDialog?.userName} de postar/comentar.`}
            </DialogDescription>
          </DialogHeader>
          <div className="space-y-3">
            <div className="space-y-1.5">
              <Label>Motivo</Label>
              <Textarea
                rows={3}
                value={actionReason}
                onChange={(e) => setActionReason(e.target.value)}
                placeholder="Descreva o motivo da ação..."
              />
            </div>
            {actionDialog?.type === 'ban' && (
              <div className="space-y-1.5">
                <Label>Duração</Label>
                <Select value={actionDuration} onValueChange={(v) => setActionDuration(v as any)}>
                  <SelectTrigger><SelectValue /></SelectTrigger>
                  <SelectContent>
                    <SelectItem value="1d">1 dia</SelectItem>
                    <SelectItem value="7d">7 dias</SelectItem>
                    <SelectItem value="30d">30 dias</SelectItem>
                    <SelectItem value="permanent">Permanente</SelectItem>
                  </SelectContent>
                </Select>
              </div>
            )}
          </div>
          <DialogFooter>
            <Button variant="outline" onClick={() => setActionDialog(null)} disabled={actionBusy}>Cancelar</Button>
            <Button
              variant={actionDialog?.type === 'ban' ? 'destructive' : 'default'}
              onClick={submitModeration}
              disabled={actionBusy || !actionReason.trim()}
            >
              {actionBusy ? 'Aplicando...' : (actionDialog?.type === 'ban' ? 'Banir' : 'Suspender')}
            </Button>
          </DialogFooter>
        </DialogContent>
      </Dialog>
    </div>
  );
};

export default Admin;
