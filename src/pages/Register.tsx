import React, { useEffect, useState } from 'react';
import { useNavigate, Link, useSearchParams } from 'react-router-dom';
import { useAuth } from '@/contexts/AuthContext';
import { Button } from '@/components/ui/button';
import { Input } from '@/components/ui/input';
import { Label } from '@/components/ui/label';
import { Textarea } from '@/components/ui/textarea';
import { Check, Loader2, Shield, Briefcase, GraduationCap, UserSearch, Upload, Wrench, ArrowLeft } from 'lucide-react';
import { motion } from 'framer-motion';
import { toast } from 'sonner';
import logo from '@/assets/safework-logo.png';
import { supabase } from '@/integrations/supabase/client';
import CvBuilder, { CvData } from '@/components/CvBuilder';
import {
  formatCNPJ, formatCNAE, formatPhoneBR, formatCEP, formatStateUF,
  isValidCNPJ, FIELD_LIMITS,
} from '@/lib/formatters';

type UserType = 'worker' | 'student' | 'unemployed';
type Step = 'account' | 'profile' | 'cv';
type CvMode = 'skip' | 'upload' | 'build';

const Register = () => {
  const navigate = useNavigate();
  const { register, loginWithGoogle, user, profile, refreshProfile } = useAuth();
  const [params] = useSearchParams();
  const [step, setStep] = useState<Step>('account');

  // Account
  const [name, setName] = useState('');
  const [email, setEmail] = useState('');
  const [password, setPassword] = useState('');
  const [submitting, setSubmitting] = useState(false);
  const [googleLoading, setGoogleLoading] = useState(false);

  // OAuth (Google) flow: user is already signed in; skip account creation
  const isOAuth = !!user;
  useEffect(() => {
    if (user) {
      setEmail(user.email || '');
      setName((prev) => prev || (user.user_metadata?.full_name as string) || (user.user_metadata?.name as string) || '');
      // If profile already complete, send to feed
      if (profile?.onboarding_completed) {
        navigate('/feed', { replace: true });
        return;
      }
      if (step === 'account') setStep('profile');
    }
  }, [user, profile, navigate, step]);

  // Type + work or academic
  const [userType, setUserType] = useState<UserType>('worker');
  const [role, setRole] = useState('');
  const [company, setCompany] = useState('');
  const [cnpj, setCnpj] = useState('');
  const [cnae, setCnae] = useState('');
  const [phone, setPhone] = useState('');
  const [cep, setCep] = useState('');
  const [street, setStreet] = useState('');
  const [city, setCity] = useState('');
  const [stateUf, setStateUf] = useState('');
  // Student
  const [institution, setInstitution] = useState('');
  const [course, setCourse] = useState('');
  const [period, setPeriod] = useState('');
  const [graduation, setGraduation] = useState('');

  // CV
  const [cvMode, setCvMode] = useState<CvMode>('skip');
  const [cvFile, setCvFile] = useState<File | null>(null);
  const [cvData, setCvData] = useState<CvData>({});

  const accountValid = isOAuth
    ? !!name.trim() && !!email.trim()
    : name.trim() && email.trim() && password.length >= 6;
  const profileValid = userType === 'worker'
    ? company.trim().length > 0 && isValidCNPJ(cnpj)
    : userType === 'student'
      ? institution.trim().length > 0 && course.trim().length > 0
      : true;

  const handleGoogle = async () => {
    setGoogleLoading(true);
    const { error, redirected } = await loginWithGoogle();
    if (error) { setGoogleLoading(false); toast.error(error); return; }
    if (redirected) return;
    setGoogleLoading(false);
    // Same-tab OAuth (rare) — stay on /register, the effect above advances
  };

  const handleFinish = async () => {
    if (!profileValid) return;
    if (!isOAuth && !accountValid) return;
    setSubmitting(true);
    let needsConfirmation = false;
    if (!isOAuth) {
      const res = await register({
        name, email, password, role,
        company: userType === 'worker' ? company : '',
        cnpj: userType === 'worker' ? cnpj : '',
        cnae: userType === 'worker' ? cnae : '',
        company_address: userType === 'worker' ? `${street}, ${city} - ${stateUf}, CEP: ${cep}` : '',
        company_phone: userType === 'worker' ? phone : '',
      });
      if (res.error) { setSubmitting(false); toast.error(res.error); return; }
      needsConfirmation = !!res.needsConfirmation;
      if (needsConfirmation) {
        setSubmitting(false);
        toast.success('Conta criada! Verifique seu e-mail antes de fazer login.');
        navigate('/login');
        return;
      }
    }

    // Auto-confirmed: persist extra fields
    try {
      const { data: { user: u } } = await supabase.auth.getUser();
      if (u) {
        let cv_file_url = '';
        if (cvMode === 'upload' && cvFile) {
          const ext = (cvFile.name.split('.').pop() || 'pdf').toLowerCase();
          const path = `${u.id}/cv-${Date.now()}.${ext}`;
          const { error: upErr } = await supabase.storage.from('cv-files').upload(path, cvFile, {
            cacheControl: '3600', upsert: true, contentType: cvFile.type || 'application/pdf',
          });
          if (!upErr) {
            cv_file_url = supabase.storage.from('cv-files').getPublicUrl(path).data.publicUrl;
          }
        }
        const academic = userType === 'student'
          ? { institution, course, period, graduation } : {};
        const updates: any = {
          onboarding_completed: true,
          user_type: userType,
          academic_info: academic as any,
          cv: (cvMode === 'build' ? cvData : {}) as any,
          cv_file_url,
        };
        if (isOAuth) {
          // Persist worker/student fields directly (handle_new_user fired with empty meta on OAuth)
          updates.name = name;
          updates.role = role;
          updates.company = userType === 'worker' ? company : '';
          updates.cnpj = userType === 'worker' ? cnpj : '';
          updates.cnae = userType === 'worker' ? cnae : '';
          updates.company_address = userType === 'worker' ? `${street}, ${city} - ${stateUf}, CEP: ${cep}` : '';
          updates.company_phone = userType === 'worker' ? phone : '';
        }
        await supabase.from('profiles').update(updates).eq('user_id', u.id);
        await refreshProfile();
      }
    } catch (e) { console.warn('post-register profile update', e); }

    setSubmitting(false);
    toast.success('Conta criada com sucesso!');
    navigate('/feed');
  };

  return (
    <div className="min-h-screen bg-background flex flex-col items-center justify-start px-4 py-8">
      <motion.div initial={{ opacity: 0 }} animate={{ opacity: 1 }} className="w-full max-w-2xl">
        <div className="text-center mb-6">
          <img src={logo} alt="SafeWork" className="w-14 h-14 rounded-2xl mx-auto mb-3" />
          <h1 className="text-xl font-display font-bold text-foreground">Criar conta SafeWork</h1>
          <p className="text-sm text-muted-foreground mt-1">
            {step === 'account' && 'Comece criando sua conta.'}
            {step === 'profile' && 'Conte-nos sobre você.'}
            {step === 'cv' && 'Adicione seu currículo (opcional).'}
          </p>
          <div className="flex items-center justify-center gap-2 mt-3">
            {(['account','profile','cv'] as Step[]).map((s, i) => (
              <div key={s} className={`h-1.5 w-8 rounded-full ${
                ['account','profile','cv'].indexOf(step) >= i ? 'bg-primary' : 'bg-muted'
              }`} />
            ))}
          </div>
        </div>

        {step === 'account' && !isOAuth && (
          <>
            <Button type="button" variant="outline" className="w-full mb-4 gap-2"
              onClick={handleGoogle} disabled={googleLoading || submitting}>
              <svg width="18" height="18" viewBox="0 0 24 24" aria-hidden="true">
                <path fill="#4285F4" d="M22.56 12.25c0-.78-.07-1.53-.2-2.25H12v4.26h5.92c-.26 1.37-1.04 2.53-2.21 3.31v2.77h3.57c2.08-1.92 3.28-4.74 3.28-8.09z"/>
                <path fill="#34A853" d="M12 23c2.97 0 5.46-.98 7.28-2.66l-3.57-2.77c-.98.66-2.23 1.06-3.71 1.06-2.86 0-5.29-1.93-6.16-4.53H2.18v2.84C3.99 20.53 7.7 23 12 23z"/>
                <path fill="#FBBC05" d="M5.84 14.1c-.22-.66-.35-1.36-.35-2.1s.13-1.44.35-2.1V7.07H2.18C1.43 8.55 1 10.22 1 12s.43 3.45 1.18 4.93l3.66-2.83z"/>
                <path fill="#EA4335" d="M12 5.38c1.62 0 3.06.56 4.21 1.64l3.15-3.15C17.45 2.09 14.97 1 12 1 7.7 1 3.99 3.47 2.18 7.07l3.66 2.84C6.71 7.31 9.14 5.38 12 5.38z"/>
              </svg>
              {googleLoading ? 'Conectando...' : 'Continuar com Google'}
            </Button>
            <div className="relative my-4">
              <div className="absolute inset-0 flex items-center"><span className="w-full border-t border-border" /></div>
              <div className="relative flex justify-center text-xs">
                <span className="bg-background px-2 text-muted-foreground">ou cadastre-se com e-mail</span>
              </div>
            </div>
            <div className="bg-card rounded-xl border border-border p-6 shadow-sm space-y-4">
              <h2 className="font-display font-semibold text-lg text-foreground flex items-center gap-2">
                <Shield className="w-4 h-4 text-primary" /> Dados da conta
              </h2>
              <div className="space-y-3">
                <div className="space-y-1">
                  <Label>Nome completo *</Label>
                  <Input value={name} onChange={(e) => setName(e.target.value)} maxLength={FIELD_LIMITS.name} />
                </div>
                <div className="space-y-1">
                  <Label>E-mail *</Label>
                  <Input type="email" value={email} onChange={(e) => setEmail(e.target.value)} maxLength={FIELD_LIMITS.email} disabled={isOAuth} readOnly={isOAuth} />
                </div>
                <div className="space-y-1">
                  <Label>Senha * (mínimo 6)</Label>
                  <Input type="password" value={password} onChange={(e) => setPassword(e.target.value)} />
                </div>
              </div>
              <div className="flex items-center justify-between pt-2">
                <Link to="/login" className="text-sm text-muted-foreground hover:text-foreground">Já tenho conta</Link>
                <Button onClick={() => setStep('profile')} disabled={!accountValid}>Continuar</Button>
              </div>
            </div>
          </>
        )}

        {step === 'profile' && (
          <div className="bg-card rounded-xl border border-border p-6 shadow-sm space-y-4">
            <h2 className="font-display font-semibold text-lg text-foreground">Você é...</h2>
            <div className="grid grid-cols-3 gap-2">
              {([
                { id: 'worker', label: 'Trabalhador', icon: Briefcase },
                { id: 'student', label: 'Estudante', icon: GraduationCap },
                { id: 'unemployed', label: 'Em busca', icon: UserSearch },
              ] as const).map(({ id, label, icon: Icon }) => (
                <button key={id} onClick={() => setUserType(id as UserType)}
                  className={`flex flex-col items-center gap-1 p-3 rounded-lg border ${
                    userType === id ? 'border-primary bg-primary/10' : 'border-border bg-background'
                  }`}>
                  <Icon className="w-5 h-5 text-primary" />
                  <span className="text-xs font-medium text-foreground">{label}</span>
                </button>
              ))}
            </div>

            {userType === 'worker' && (
              <div className="border-t border-border pt-4 space-y-3">
                <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                  <div className="space-y-1">
                    <Label>Cargo</Label>
                    <Input value={role} onChange={(e) => setRole(e.target.value)} maxLength={FIELD_LIMITS.role} />
                  </div>
                  <div className="space-y-1">
                    <Label>Razão Social *</Label>
                    <Input value={company} onChange={(e) => setCompany(e.target.value)} maxLength={FIELD_LIMITS.company} />
                  </div>
                  <div className="space-y-1">
                    <Label>CNPJ *</Label>
                    <Input value={cnpj} onChange={(e) => setCnpj(formatCNPJ(e.target.value))} placeholder="00.000.000/0001-00" />
                  </div>
                  <div className="space-y-1">
                    <Label>CNAE</Label>
                    <Input value={cnae} onChange={(e) => setCnae(formatCNAE(e.target.value))} />
                  </div>
                  <div className="space-y-1">
                    <Label>Telefone</Label>
                    <Input value={phone} onChange={(e) => setPhone(formatPhoneBR(e.target.value))} />
                  </div>
                  <div className="space-y-1">
                    <Label>CEP</Label>
                    <Input value={cep} onChange={(e) => setCep(formatCEP(e.target.value))} />
                  </div>
                  <div className="space-y-1 sm:col-span-2">
                    <Label>Rua / Av</Label>
                    <Input value={street} onChange={(e) => setStreet(e.target.value)} maxLength={FIELD_LIMITS.street} />
                  </div>
                  <div className="space-y-1">
                    <Label>Cidade</Label>
                    <Input value={city} onChange={(e) => setCity(e.target.value)} maxLength={FIELD_LIMITS.city} />
                  </div>
                  <div className="space-y-1">
                    <Label>Estado</Label>
                    <Input value={stateUf} onChange={(e) => setStateUf(formatStateUF(e.target.value))} />
                  </div>
                </div>
              </div>
            )}

            {userType === 'student' && (
              <div className="border-t border-border pt-4 grid grid-cols-1 sm:grid-cols-2 gap-3">
                <div className="space-y-1 sm:col-span-2">
                  <Label>Instituição *</Label>
                  <Input value={institution} onChange={(e) => setInstitution(e.target.value)} />
                </div>
                <div className="space-y-1">
                  <Label>Curso *</Label>
                  <Input value={course} onChange={(e) => setCourse(e.target.value)} />
                </div>
                <div className="space-y-1">
                  <Label>Período</Label>
                  <Input value={period} onChange={(e) => setPeriod(e.target.value)} placeholder="3º semestre" />
                </div>
                <div className="space-y-1 sm:col-span-2">
                  <Label>Previsão de formatura</Label>
                  <Input value={graduation} onChange={(e) => setGraduation(e.target.value)} placeholder="12/2027" />
                </div>
              </div>
            )}

            {userType === 'unemployed' && (
              <p className="text-xs text-muted-foreground border-t border-border pt-4">
                Você poderá adicionar um currículo na próxima etapa para destacar sua experiência.
              </p>
            )}

            <div className="flex items-center justify-between pt-2">
              {isOAuth ? <span /> : (
                <Button variant="ghost" onClick={() => setStep('account')}>
                  <ArrowLeft className="w-4 h-4 mr-1" /> Voltar
                </Button>
              )}
              <Button onClick={() => setStep('cv')} disabled={!profileValid}>Continuar</Button>
            </div>
          </div>
        )}

        {step === 'cv' && (
          <div className="bg-card rounded-xl border border-border p-6 shadow-sm space-y-4">
            <h2 className="font-display font-semibold text-lg text-foreground">Currículo (opcional)</h2>
            <p className="text-sm text-muted-foreground">
              Adicione um currículo ao seu perfil. Você pode pular essa etapa e adicionar depois.
            </p>
            <div className="grid grid-cols-3 gap-2">
              {([
                { id: 'skip', label: 'Pular', icon: ArrowLeft },
                { id: 'upload', label: 'Enviar PDF', icon: Upload },
                { id: 'build', label: 'Montar', icon: Wrench },
              ] as const).map(({ id, label, icon: Icon }) => (
                <button key={id} onClick={() => setCvMode(id as CvMode)}
                  className={`flex flex-col items-center gap-1 p-3 rounded-lg border ${
                    cvMode === id ? 'border-primary bg-primary/10' : 'border-border bg-background'
                  }`}>
                  <Icon className="w-5 h-5 text-primary" />
                  <span className="text-xs font-medium text-foreground">{label}</span>
                </button>
              ))}
            </div>

            {cvMode === 'upload' && (
              <div className="space-y-2">
                <Label>Arquivo PDF</Label>
                <Input type="file" accept=".pdf" onChange={(e) => setCvFile(e.target.files?.[0] || null)} />
                {cvFile && <p className="text-xs text-muted-foreground">{cvFile.name}</p>}
              </div>
            )}

            {cvMode === 'build' && (
              <CvBuilder value={cvData} onChange={setCvData} />
            )}

            <div className="flex items-center justify-between pt-2">
              <Button variant="ghost" onClick={() => setStep('profile')}>
                <ArrowLeft className="w-4 h-4 mr-1" /> Voltar
              </Button>
              <Button onClick={handleFinish} disabled={submitting}>
                {submitting
                  ? <><Loader2 className="w-4 h-4 mr-1 animate-spin" /> Criando...</>
                  : <>Finalizar cadastro <Check className="w-4 h-4 ml-1" /></>}
              </Button>
            </div>
          </div>
        )}
      </motion.div>
    </div>
  );
};

export default Register;
