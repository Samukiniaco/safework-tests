import React, { useEffect, useState } from 'react';
import { useNavigate } from 'react-router-dom';
import { useAuth } from '@/contexts/AuthContext';
import { useTheme } from '@/contexts/ThemeContext';
import { useUserRoles } from '@/hooks/useUserRole';
import { ArrowLeft, Moon, Sun, Bell, HelpCircle, LogOut, ChevronRight, KeyRound, Smartphone, ShieldCheck, FileText, Users, Heart, ShieldAlert, Shield } from 'lucide-react';
import { Switch } from '@/components/ui/switch';
import { Input } from '@/components/ui/input';
import { Label } from '@/components/ui/label';
import { Button } from '@/components/ui/button';
import { Badge } from '@/components/ui/badge';
import {
  Dialog,
  DialogContent,
  DialogDescription,
  DialogFooter,
  DialogHeader,
  DialogTitle,
} from '@/components/ui/dialog';
import { Accordion, AccordionContent, AccordionItem, AccordionTrigger } from '@/components/ui/accordion';
import BottomNav from '@/components/BottomNav';
import QrCode from '@/components/QrCode';
import { supabase } from '@/integrations/supabase/client';
import { toast } from 'sonner';
import { formatDistanceToNow } from 'date-fns';
import { ptBR } from 'date-fns/locale';

interface LoginEvent {
  id: string;
  ip: string | null;
  user_agent: string | null;
  created_at: string;
}

interface DeviceGroup {
  key: string;
  ip: string | null;
  user_agent: string | null;
  count: number;
  lastSeen: string;
  firstSeen: string;
}

const groupDevices = (events: LoginEvent[]): DeviceGroup[] => {
  const map = new Map<string, DeviceGroup>();
  for (const e of events) {
    const key = `${e.user_agent || 'unknown-ua'}|${e.ip || 'unknown-ip'}`;
    const g = map.get(key);
    if (g) {
      g.count += 1;
      if (e.created_at > g.lastSeen) g.lastSeen = e.created_at;
      if (e.created_at < g.firstSeen) g.firstSeen = e.created_at;
    } else {
      map.set(key, {
        key, ip: e.ip, user_agent: e.user_agent, count: 1,
        lastSeen: e.created_at, firstSeen: e.created_at,
      });
    }
  }
  return Array.from(map.values()).sort((a, b) => b.lastSeen.localeCompare(a.lastSeen));
};

const detectDevice = (ua: string | null) => {
  if (!ua) return 'Dispositivo desconhecido';
  if (/iPhone/i.test(ua)) return 'iPhone';
  if (/iPad/i.test(ua)) return 'iPad';
  if (/Android/i.test(ua)) return 'Android';
  if (/Windows/i.test(ua)) return 'Windows';
  if (/Mac OS/i.test(ua)) return 'Mac';
  if (/Linux/i.test(ua)) return 'Linux';
  return 'Navegador';
};

const SettingsPage = () => {
  const navigate = useNavigate();
  const { logout, user } = useAuth();
  const { isDark, toggle } = useTheme();
  const { isAdmin, isModerator, highestRole } = useUserRoles(user?.id);

  // Change password
  const [showPwdDialog, setShowPwdDialog] = useState(false);
  const [currentPwd, setCurrentPwd] = useState('');
  const [newPwd, setNewPwd] = useState('');
  const [confirmPwd, setConfirmPwd] = useState('');
  const [pwdLoading, setPwdLoading] = useState(false);

  // Devices
  const [showDevices, setShowDevices] = useState(false);
  const [devices, setDevices] = useState<LoginEvent[]>([]);
  const [devicesLoading, setDevicesLoading] = useState(false);
  const [revoking, setRevoking] = useState(false);

  // 2FA real
  const [show2FA, setShow2FA] = useState(false);
  const [twoFAEnabled, setTwoFAEnabled] = useState(false);
  const [enrollUrl, setEnrollUrl] = useState<string>('');
  const [enrollSecret, setEnrollSecret] = useState<string>('');
  const [code2FA, setCode2FA] = useState('');
  const [busy2FA, setBusy2FA] = useState(false);

  // Help
  const [showHelp, setShowHelp] = useState(false);

  const loadDevices = async () => {
    if (!user) return;
    setDevicesLoading(true);
    const { data } = await supabase
      .from('login_events')
      .select('id, ip, user_agent, created_at')
      .eq('user_id', user.id)
      .order('created_at', { ascending: false })
      .limit(200);
    setDevices((data || []) as LoginEvent[]);
    setDevicesLoading(false);
  };

  useEffect(() => { if (showDevices) loadDevices(); }, [showDevices]);

  // Load 2FA state
  useEffect(() => {
    if (!user) return;
    supabase.from('user_2fa').select('enabled').eq('user_id', user.id).maybeSingle()
      .then(({ data }) => setTwoFAEnabled(!!data?.enabled));
  }, [user]);

  const handleChangePassword = async () => {
    if (!user?.email) return;
    if (newPwd.length < 6) return toast.error('Nova senha deve ter no mínimo 6 caracteres');
    if (newPwd !== confirmPwd) return toast.error('Senhas não conferem');
    setPwdLoading(true);
    const { error: signErr } = await supabase.auth.signInWithPassword({ email: user.email, password: currentPwd });
    if (signErr) { setPwdLoading(false); return toast.error('Senha atual incorreta'); }
    const { error } = await supabase.auth.updateUser({ password: newPwd });
    setPwdLoading(false);
    if (error) return toast.error(error.message);
    toast.success('Senha alterada com sucesso');
    setShowPwdDialog(false);
    setCurrentPwd(''); setNewPwd(''); setConfirmPwd('');
  };

  const open2FA = async () => {
    setShow2FA(true);
    setCode2FA('');
    if (twoFAEnabled) return;
    setBusy2FA(true);
    const { data, error } = await supabase.functions.invoke('totp-2fa', { body: { action: 'enroll' } });
    setBusy2FA(false);
    if (error || data?.error) return toast.error(data?.error || error?.message || 'Falha ao gerar QR');
    setEnrollUrl(data.otpauth_url);
    setEnrollSecret(data.secret);
  };

  const verifyEnroll = async () => {
    if (code2FA.length !== 6) return toast.error('Digite o código de 6 dígitos');
    setBusy2FA(true);
    const { data, error } = await supabase.functions.invoke('totp-2fa', { body: { action: 'verify_enroll', code: code2FA } });
    setBusy2FA(false);
    if (error || data?.error) return toast.error(data?.error === 'invalid_code' ? 'Código inválido' : data?.error || error?.message || 'Erro');
    toast.success('2FA ativado!');
    setTwoFAEnabled(true);
    setEnrollUrl(''); setEnrollSecret(''); setCode2FA('');
  };

  const disable2FA = async () => {
    setBusy2FA(true);
    const { data, error } = await supabase.functions.invoke('totp-2fa', { body: { action: 'disable', code: code2FA } });
    setBusy2FA(false);
    if (error || data?.error) return toast.error(data?.error === 'invalid_code' ? 'Código inválido' : data?.error || error?.message || 'Erro');
    toast.success('2FA desativado');
    setTwoFAEnabled(false);
    setShow2FA(false); setCode2FA('');
  };

  const sections: any[] = [
    {
      title: 'Aparência',
      items: [
        { icon: isDark ? Moon : Sun, label: 'Modo Escuro', action: <Switch checked={isDark} onCheckedChange={toggle} /> },
      ],
    },
    {
      title: 'Segurança & Privacidade',
      items: [
        { icon: KeyRound, label: 'Alterar senha', onClick: () => setShowPwdDialog(true) },
        { icon: Smartphone, label: 'Dispositivos conectados', onClick: () => setShowDevices(true) },
        {
          icon: ShieldCheck,
          label: 'Autenticação em dois fatores (2FA)',
          right: twoFAEnabled ? <Badge>Ativo</Badge> : <Badge variant="outline">Inativo</Badge>,
          onClick: open2FA,
        },
      ],
    },
    {
      title: 'Conta',
      items: [
        { icon: Bell, label: 'Preferências de notificação', onClick: () => navigate('/settings/notifications') },
      ],
    },
  ];

  if (isAdmin || isModerator) {
    sections.push({
      title: `Administração · ${highestRole.toUpperCase()}`,
      items: [
        { icon: ShieldAlert, label: 'Painel administrativo', onClick: () => navigate('/admin') },
      ],
    });
  }

  sections.push({
    title: 'Suporte',
    items: [
      { icon: HelpCircle, label: 'Central de Ajuda', onClick: () => setShowHelp(true) },
    ],
  });

  return (
    <div className="min-h-screen bg-background pb-20">
      <header className="sticky top-0 bg-card border-b border-border z-40 px-4 h-14 flex items-center gap-3">
        <button onClick={() => navigate(-1)} className="text-muted-foreground hover:text-foreground">
          <ArrowLeft className="w-5 h-5" />
        </button>
        <h1 className="font-display font-semibold text-foreground">Configurações</h1>
      </header>

      <div className="max-w-lg mx-auto">
        {sections.map((section) => (
          <div key={section.title} className="mt-4">
            <h2 className="text-xs font-semibold text-muted-foreground uppercase tracking-wider px-4 mb-1">{section.title}</h2>
            <div className="bg-card border-y border-border">
              {section.items.map((item: any, i: number) => (
                <button
                  key={i}
                  onClick={item.onClick}
                  className="w-full flex items-center justify-between px-4 py-3 hover:bg-muted transition-colors border-b border-border last:border-0"
                >
                  <div className="flex items-center gap-3">
                    <item.icon className="w-5 h-5 text-muted-foreground" />
                    <span className="text-sm text-foreground text-left">{item.label}</span>
                  </div>
                  {item.action ?? item.right ?? <ChevronRight className="w-4 h-4 text-muted-foreground" />}
                </button>
              ))}
            </div>
          </div>
        ))}

        <div className="p-4 mt-4">
          <button
            onClick={() => { logout(); navigate('/login'); }}
            className="w-full flex items-center justify-center gap-2 py-3 text-destructive text-sm font-medium hover:bg-destructive/10 rounded-lg transition-colors"
          >
            <LogOut className="w-4 h-4" />
            Sair da conta
          </button>
        </div>

        <p className="text-center text-xs text-muted-foreground pb-4">SafeWork v1.0</p>
      </div>

      {/* Change Password */}
      <Dialog open={showPwdDialog} onOpenChange={setShowPwdDialog}>
        <DialogContent className="max-w-sm">
          <DialogHeader>
            <DialogTitle>Alterar senha</DialogTitle>
            <DialogDescription>Confirme sua senha atual e defina uma nova.</DialogDescription>
          </DialogHeader>
          <div className="space-y-3">
            <div className="space-y-1.5">
              <Label htmlFor="current">Senha atual</Label>
              <Input id="current" type="password" value={currentPwd} onChange={(e) => setCurrentPwd(e.target.value)} />
            </div>
            <div className="space-y-1.5">
              <Label htmlFor="new">Nova senha</Label>
              <Input id="new" type="password" value={newPwd} onChange={(e) => setNewPwd(e.target.value)} />
            </div>
            <div className="space-y-1.5">
              <Label htmlFor="confirm">Confirmar nova senha</Label>
              <Input id="confirm" type="password" value={confirmPwd} onChange={(e) => setConfirmPwd(e.target.value)} />
            </div>
          </div>
          <DialogFooter>
            <Button variant="outline" onClick={() => setShowPwdDialog(false)}>Cancelar</Button>
            <Button onClick={handleChangePassword} disabled={pwdLoading}>{pwdLoading ? 'Salvando...' : 'Salvar'}</Button>
          </DialogFooter>
        </DialogContent>
      </Dialog>

      {/* Devices */}
      <Dialog open={showDevices} onOpenChange={setShowDevices}>
        <DialogContent className="max-w-md">
          <DialogHeader>
            <DialogTitle>Dispositivos conectados</DialogTitle>
            <DialogDescription>Histórico recente de logins na sua conta.</DialogDescription>
          </DialogHeader>
          <div className="max-h-80 overflow-y-auto space-y-2">
            {devicesLoading && <p className="text-sm text-muted-foreground text-center py-4">Carregando...</p>}
            {!devicesLoading && devices.length === 0 && (
              <p className="text-sm text-muted-foreground text-center py-4">
                Nenhum login registrado ainda. Histórico passa a ser registrado a partir da próxima sessão.
              </p>
            )}
            {groupDevices(devices).map((d) => (
              <div key={d.key} className="flex items-start gap-3 p-3 bg-muted rounded-lg">
                <Smartphone className="w-5 h-5 text-muted-foreground shrink-0 mt-0.5" />
                <div className="flex-1 min-w-0">
                  <p className="text-sm font-medium text-foreground">
                    {detectDevice(d.user_agent)}
                    {d.count > 1 && <span className="ml-2 text-xs text-muted-foreground">({d.count} acessos)</span>}
                  </p>
                  <p className="text-xs text-muted-foreground">
                    {d.ip || 'IP não disponível'} · última atividade {formatDistanceToNow(new Date(d.lastSeen), { locale: ptBR, addSuffix: true })}
                  </p>
                </div>
              </div>
            ))}
          </div>
          <DialogFooter>
            <Button
              variant="destructive"
              disabled={revoking}
              onClick={async () => {
                setRevoking(true);
                try {
                  const { data, error } = await supabase.functions.invoke('revoke-other-sessions');
                  if (error || data?.error) throw new Error(data?.error || error?.message || 'Falha');
                  toast.success('Outras sessões encerradas');
                  loadDevices();
                } catch (e: any) {
                  toast.error(e?.message || 'Falha ao encerrar sessões');
                } finally {
                  setRevoking(false);
                }
              }}
            >
              {revoking ? 'Encerrando...' : 'Encerrar outras sessões'}
            </Button>
            <Button variant="outline" onClick={() => setShowDevices(false)}>Fechar</Button>
          </DialogFooter>
        </DialogContent>
      </Dialog>

      {/* 2FA */}
      <Dialog open={show2FA} onOpenChange={(v) => { setShow2FA(v); if (!v) { setEnrollUrl(''); setEnrollSecret(''); setCode2FA(''); } }}>
        <DialogContent className="max-w-sm">
          <DialogHeader>
            <DialogTitle>Autenticação em dois fatores</DialogTitle>
            <DialogDescription>
              {twoFAEnabled
                ? 'Sua conta está protegida com 2FA. Para desativar, informe um código atual do app.'
                : 'Escaneie o QR Code com Google Authenticator, Authy, 1Password ou similar e digite o código de 6 dígitos.'}
            </DialogDescription>
          </DialogHeader>

          {!twoFAEnabled && (
            <>
              {busy2FA && !enrollUrl ? (
                <p className="text-sm text-muted-foreground text-center py-6">Gerando QR Code...</p>
              ) : (
                <>
                  {enrollUrl && (
                    <div className="flex flex-col items-center gap-3">
                      <div className="bg-white p-3 rounded-lg">
                        <QrCode value={enrollUrl} size={180} />
                      </div>
                      <p className="text-[11px] text-muted-foreground break-all text-center font-mono">{enrollSecret}</p>
                    </div>
                  )}
                  <Input
                    inputMode="numeric"
                    maxLength={6}
                    placeholder="Código de 6 dígitos"
                    value={code2FA}
                    onChange={(e) => setCode2FA(e.target.value.replace(/\D/g, '').slice(0, 6))}
                    className="text-center tracking-widest text-lg"
                  />
                </>
              )}
              <DialogFooter>
                <Button variant="outline" onClick={() => setShow2FA(false)}>Cancelar</Button>
                <Button onClick={verifyEnroll} disabled={busy2FA || code2FA.length !== 6}>
                  {busy2FA ? 'Verificando...' : 'Ativar 2FA'}
                </Button>
              </DialogFooter>
            </>
          )}

          {twoFAEnabled && (
            <>
              <Input
                inputMode="numeric"
                maxLength={6}
                placeholder="Código atual"
                value={code2FA}
                onChange={(e) => setCode2FA(e.target.value.replace(/\D/g, '').slice(0, 6))}
                className="text-center tracking-widest text-lg"
              />
              <DialogFooter>
                <Button variant="outline" onClick={() => setShow2FA(false)}>Fechar</Button>
                <Button variant="destructive" onClick={disable2FA} disabled={busy2FA || code2FA.length !== 6}>
                  {busy2FA ? 'Processando...' : 'Desativar 2FA'}
                </Button>
              </DialogFooter>
            </>
          )}
        </DialogContent>
      </Dialog>

      {/* Help */}
      <Dialog open={showHelp} onOpenChange={setShowHelp}>
        <DialogContent className="max-w-lg max-h-[80vh] overflow-y-auto">
          <DialogHeader>
            <DialogTitle>Central de Ajuda</DialogTitle>
            <DialogDescription>Aprenda a usar as principais funcionalidades do SafeWork.</DialogDescription>
          </DialogHeader>
          <Accordion type="single" collapsible className="w-full">
            <AccordionItem value="plans">
              <AccordionTrigger>
                <div className="flex items-center gap-2"><FileText className="w-4 h-4 text-primary" /> Como criar um plano (PGR/PCMSO)</div>
              </AccordionTrigger>
              <AccordionContent className="text-sm text-muted-foreground space-y-2">
                <p>1. Acesse a aba <strong className="text-foreground">Planos</strong>.</p>
                <p>2. Escolha PGR, PCMSO ou PGR+PCMSO integrado.</p>
                <p>3. Adicione os riscos. A IA classifica severidade (1-5) e probabilidade (1-5) automaticamente.</p>
                <p>4. Visualize a posição na matriz 5×5 e gere a pré-visualização do PDF antes de baixar.</p>
              </AccordionContent>
            </AccordionItem>
            <AccordionItem value="post">
              <AccordionTrigger>
                <div className="flex items-center gap-2"><FileText className="w-4 h-4 text-primary" /> Postar e interagir</div>
              </AccordionTrigger>
              <AccordionContent className="text-sm text-muted-foreground space-y-2">
                <p>Toque no <strong className="text-foreground">+</strong> central. Anexe imagens, vídeos ou PDFs. Toque em ⋯ para denunciar conteúdos impróprios.</p>
              </AccordionContent>
            </AccordionItem>
            <AccordionItem value="follow">
              <AccordionTrigger>
                <div className="flex items-center gap-2"><Users className="w-4 h-4 text-primary" /> Seguir pessoas</div>
              </AccordionTrigger>
              <AccordionContent className="text-sm text-muted-foreground space-y-2">
                <p>Use a Busca, abra o perfil e toque em Seguir. A aba "Seguindo" no feed mostra apenas posts de quem você segue.</p>
              </AccordionContent>
            </AccordionItem>
            <AccordionItem value="security">
              <AccordionTrigger>
                <div className="flex items-center gap-2"><Shield className="w-4 h-4 text-primary" /> Segurança</div>
              </AccordionTrigger>
              <AccordionContent className="text-sm text-muted-foreground space-y-2">
                <p>Ative 2FA, revise os dispositivos conectados e altere a senha periodicamente.</p>
              </AccordionContent>
            </AccordionItem>
            <AccordionItem value="report">
              <AccordionTrigger>
                <div className="flex items-center gap-2"><Heart className="w-4 h-4 text-primary" /> Denunciar conteúdo</div>
              </AccordionTrigger>
              <AccordionContent className="text-sm text-muted-foreground space-y-2">
                <p>Toque nos três pontos (⋯) no canto de qualquer post ou perfil e escolha Denunciar. A equipe de moderação analisa todas as denúncias.</p>
              </AccordionContent>
            </AccordionItem>
          </Accordion>
          <DialogFooter>
            <Button variant="outline" onClick={() => setShowHelp(false)}>Fechar</Button>
          </DialogFooter>
        </DialogContent>
      </Dialog>

      <BottomNav />
    </div>
  );
};

export default SettingsPage;
