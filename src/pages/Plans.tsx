import React, { useState, useMemo, useRef } from 'react';
import { useNavigate } from 'react-router-dom';
import { useAuth } from '@/contexts/AuthContext';
import { usePosts } from '@/contexts/PostsContext';
import { supabase } from '@/integrations/supabase/client';
import { Button } from '@/components/ui/button';
import { Input } from '@/components/ui/input';
import { Label } from '@/components/ui/label';
import {
  ArrowLeft, FileText, Plus, Trash2, Loader2, Sparkles, Eye, History,
  ClipboardList, Upload, Send, Camera, X,
} from 'lucide-react';
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from '@/components/ui/select';
import BottomNav from '@/components/BottomNav';
import { toast } from 'sonner';
import {
  RISK_TYPES,
  RiskInput,
  RiskClassified,
  classifyRiskWithAI,
  generateActionPlan,
  expandRiskForPgr,
  buildFallbackPgrSections,
} from '@/lib/riskClassification';
import { generatePlanPdf, downloadPlanPdf } from '@/lib/generatePlanPdf';
import {
  severityToNumber,
  probabilityToNumber,
  scoreToLevel,
  levelColor,
  SEVERITY_5,
  PROBABILITY_5,
} from '@/lib/risk5x5';
import RiskMatrix5x5 from '@/components/RiskMatrix5x5';
import PdfPreview from '@/components/PdfPreview';
import { Textarea } from '@/components/ui/textarea';
import { Dialog, DialogContent, DialogHeader, DialogTitle, DialogFooter } from '@/components/ui/dialog';
import { motion, AnimatePresence } from 'framer-motion';
import { formatDistanceToNow } from 'date-fns';
import { ptBR } from 'date-fns/locale';

type PlanType = 'PGR';

interface SavedPlan {
  id: string;
  title: string;
  planType: PlanType;
  createdAt: string;
  company: { name: string; cnpj: string; cnae?: string; address?: string; phone?: string };
  responsible: { name: string; role: string };
  risks: (RiskClassified & { severityNum: number; probabilityNum: number })[];
  actions: ReturnType<typeof generateActionPlan>;
  optionalSections?: string[];
}

const STORAGE_KEY = 'hw_action_plans';
const loadPlans = (): SavedPlan[] => {
  try {
    const raw = JSON.parse(localStorage.getItem(STORAGE_KEY) || '[]');
    return Array.isArray(raw)
      ? raw.map((plan) => ({
          ...plan,
          planType: 'PGR' as const,
          title: typeof plan?.company?.name === 'string' ? `PGR — ${plan.company.name}` : 'PGR — Empresa',
        }))
      : [];
  } catch {
    return [];
  }
};
const savePlans = (plans: SavedPlan[]) => localStorage.setItem(STORAGE_KEY, JSON.stringify(plans));

const Plans = () => {
  const navigate = useNavigate();
  const { profile, user } = useAuth();
  const { addPost } = usePosts();

  const [savedPlans, setSavedPlans] = useState<SavedPlan[]>(loadPlans());
  const [view, setView] = useState<'list' | 'create'>('list');

  const [risks, setRisks] = useState<RiskInput[]>([{ type: '', description: '', location: '' }]);
  const [classifying, setClassifying] = useState(false);
  const [classified, setClassified] = useState<(RiskClassified & { severityNum: number; probabilityNum: number })[]>([]);
  const [generatingPdf, setGeneratingPdf] = useState(false);

  const [previewBlob, setPreviewBlob] = useState<Blob | null>(null);
  const [previewName, setPreviewName] = useState('');
  const [showPreview, setShowPreview] = useState(false);
  const [uploadingFile, setUploadingFile] = useState(false);
  const [uploadingPhoto, setUploadingPhoto] = useState<number | null>(null);
  const [publishingId, setPublishingId] = useState<string | null>(null);
  const [publishingPlan, setPublishingPlan] = useState<SavedPlan | null>(null);
  const [publishCaption, setPublishCaption] = useState('');
  const [publishReplaceFile, setPublishReplaceFile] = useState<File | null>(null);
  const fileInputRef = useRef<HTMLInputElement>(null);
  const replaceFileInputRef = useRef<HTMLInputElement>(null);

  const validRisks = useMemo(() => risks.filter((r) => r.type && r.description.trim()), [risks]);
  const actionPlan = useMemo(() => generateActionPlan(classified), [classified]);

  const updateRisk = (i: number, field: keyof RiskInput, value: string) => {
    const updated = [...risks];
    updated[i] = { ...updated[i], [field]: value };
    setRisks(updated);
  };

  const handlePhotoUpload = async (i: number, file: File) => {
    if (!user) return;
    if (file.size > 5 * 1024 * 1024) {
      toast.error('Foto deve ter até 5MB');
      return;
    }
    setUploadingPhoto(i);
    try {
      const ext = file.name.split('.').pop() || 'jpg';
      const path = `${user.id}/${crypto.randomUUID()}.${ext}`;
      const { error: upErr } = await supabase.storage.from('risk-photos').upload(path, file, {
        cacheControl: '3600', upsert: false, contentType: file.type,
      });
      if (upErr) throw upErr;
      const { data: pub } = supabase.storage.from('risk-photos').getPublicUrl(path);
      updateRisk(i, 'photo_url', pub.publicUrl);
      toast.success('Foto anexada — a IA vai analisar visualmente');
    } catch (e: any) {
      toast.error('Erro ao enviar foto: ' + (e?.message || ''));
    } finally {
      setUploadingPhoto(null);
    }
  };

  const handleImportPdf = async (file: File) => {
    if (!user) return;
    if (file.size > 20 * 1024 * 1024) {
      toast.error('Arquivo deve ter até 20 MB');
      return;
    }
    setUploadingFile(true);
    try {
      const ext = (file.name.split('.').pop() || 'pdf').toLowerCase();
      const path = `${user.id}/${crypto.randomUUID()}.${ext}`;
      const { error: upErr } = await supabase.storage.from('pgr-files').upload(path, file, {
        cacheControl: '3600', upsert: false, contentType: file.type,
      });
      if (upErr) throw upErr;
      const { data: pub } = supabase.storage.from('pgr-files').getPublicUrl(path);
      const importedPlan: SavedPlan = {
        id: Date.now().toString(),
        title: `PGR Importado — ${file.name.replace(/\.[^.]+$/, '')}`,
        planType: 'PGR',
        createdAt: new Date().toISOString(),
        company: {
          name: profile?.company || 'Empresa',
          cnpj: profile?.cnpj || '',
          cnae: profile?.cnae,
          address: profile?.company_address,
          phone: profile?.company_phone,
        },
        responsible: { name: profile?.name || '', role: profile?.role || 'Responsável Técnico' },
        risks: [],
        actions: [],
        // @ts-expect-error: extending the local type loosely on imported plans
        importedFile: { url: pub.publicUrl, name: file.name, mime: file.type },
      };
      const next = [importedPlan, ...savedPlans];
      savePlans(next);
      setSavedPlans(next);
      toast.success('PGR importado!');
    } catch (e: any) {
      toast.error('Falha no upload: ' + (e?.message || ''));
    } finally {
      setUploadingFile(false);
    }
  };

  const openPublishDialog = (plan: SavedPlan) => {
    setPublishingPlan(plan);
    setPublishCaption(`Compartilhando o ${plan.title}.`);
    setPublishReplaceFile(null);
  };

  const closePublishDialog = () => {
    setPublishingPlan(null);
    setPublishCaption('');
    setPublishReplaceFile(null);
  };

  const confirmPublish = async () => {
    const plan = publishingPlan;
    if (!user || !plan) return;
    setPublishingId(plan.id);
    try {
      let url: string;
      let fileName: string;
      const imported = (plan as any).importedFile as { url: string; name: string; mime?: string } | undefined;
      if (publishReplaceFile) {
        // User chose to replace the attached PDF.
        const ext = (publishReplaceFile.name.split('.').pop() || 'pdf').toLowerCase();
        const path = `${user.id}/${crypto.randomUUID()}.${ext}`;
        const { error: upErr } = await supabase.storage.from('pgr-files').upload(path, publishReplaceFile, {
          cacheControl: '3600', upsert: false, contentType: publishReplaceFile.type || 'application/pdf',
        });
        if (upErr) throw upErr;
        const { data: pub } = supabase.storage.from('pgr-files').getPublicUrl(path);
        url = pub.publicUrl;
        fileName = publishReplaceFile.name;
      } else if (imported?.url) {
        url = imported.url;
        fileName = imported.name || `PGR-${plan.company.name}.pdf`;
      } else {
        // Re-render the PDF, upload to pgr-files, then attach.
        const blob = generatePlanPdf({
          title: plan.title, planType: plan.planType, company: plan.company,
          responsible: plan.responsible,
          risks: plan.risks.map((r: any) => ({
            type: r.type, description: r.description, location: r.location,
            severity: r.severity, probability: r.probability, classification: r.classification,
            severityNum: r.severityNum, probabilityNum: r.probabilityNum, expanded: r.expanded,
          })),
          actions: plan.actions,
        });
        const path = `${user.id}/${crypto.randomUUID()}.pdf`;
        const { error: upErr } = await supabase.storage.from('pgr-files').upload(path, blob, {
          cacheControl: '3600', upsert: false, contentType: 'application/pdf',
        });
        if (upErr) throw upErr;
        const { data: pub } = supabase.storage.from('pgr-files').getPublicUrl(path);
        url = pub.publicUrl;
        fileName = `PGR-${plan.company.name.replace(/\s+/g, '_')}.pdf`;
      }
      await addPost(
        publishCaption.trim() || `Compartilhando o ${plan.title}.`,
        [{ type: 'document', url, name: fileName, mimeType: 'application/pdf' }],
      );
      toast.success('Publicado no feed!');
      closePublishDialog();
      navigate('/feed');
    } catch (e: any) {
      toast.error('Falha ao publicar: ' + (e?.message || ''));
    } finally {
      setPublishingId(null);
    }
  };

  const updateClassifiedNum = (i: number, field: 'severityNum' | 'probabilityNum', value: number) => {
    const next = [...classified];
    next[i] = { ...next[i], [field]: value };
    next[i].classification = scoreToLevel(next[i].severityNum * next[i].probabilityNum);
    setClassified(next);
  };

  const runClassification = async () => {
    if (validRisks.length === 0) return toast.error('Adicione ao menos um risco');
    setClassifying(true);
    try {
      const results = await Promise.all(validRisks.map((r) => classifyRiskWithAI(r)));
      const enriched = results.map((r) => {
        const sev = severityToNumber(r.severity);
        const prob = probabilityToNumber(r.probability);
        return {
          ...r,
          severityNum: sev,
          probabilityNum: prob,
          classification: scoreToLevel(sev * prob),
        };
      });
      setClassified(enriched);
      toast.success('Riscos classificados! Ajuste os valores S/P se necessário.');
    } catch (e: any) {
      toast.error(e?.message || 'Erro ao classificar');
    } finally {
      setClassifying(false);
    }
  };

  const buildPlan = (): SavedPlan | null => {
    if (!profile) { toast.error('Perfil não carregado'); return null; }
    if (classified.length === 0) { toast.error('Classifique os riscos antes'); return null; }
    return {
      id: Date.now().toString(),
      title: `PGR — ${profile.company || 'Empresa'}`,
      planType: 'PGR',
      createdAt: new Date().toISOString(),
      company: {
        name: profile.company, cnpj: profile.cnpj, cnae: profile.cnae,
        address: profile.company_address, phone: profile.company_phone,
      },
      responsible: { name: profile.name, role: profile.role || 'Responsável Técnico' },
      risks: classified,
      actions: actionPlan,
    };
  };

  const expandPlanRisks = async (plan: SavedPlan) => {
    return Promise.all(
      plan.risks.map(async (risk) => {
        try {
          const expanded = risk.expanded || await expandRiskForPgr(risk);
          return { ...risk, expanded };
        } catch {
          return { ...risk, expanded: buildFallbackPgrSections(risk) };
        }
      }),
    );
  };

  const handlePreview = async () => {
    const plan = buildPlan();
    if (!plan) return;
    setGeneratingPdf(true);
    try {
      const enrichedRisks = await expandPlanRisks(plan);
      const blob = generatePlanPdf({
        title: plan.title, planType: plan.planType, company: plan.company,
        responsible: plan.responsible,
        risks: enrichedRisks.map((r) => ({
          type: r.type, description: r.description, location: r.location,
          severity: r.severity, probability: r.probability, classification: r.classification,
          severityNum: r.severityNum, probabilityNum: r.probabilityNum, expanded: r.expanded,
        })),
        actions: generateActionPlan(enrichedRisks),
      });
      setPreviewBlob(blob);
      setPreviewName(`${plan.planType}-${plan.company.name.replace(/\s+/g, '_')}.pdf`);
      setShowPreview(true);
    } finally {
      setGeneratingPdf(false);
    }
  };

  const handleSaveAndDownload = async () => {
    const plan = buildPlan();
    if (!plan) return;
    setGeneratingPdf(true);
    try {
      const enrichedRisks = await expandPlanRisks(plan);
      const enrichedActions = generateActionPlan(enrichedRisks);
      const completedPlan = { ...plan, risks: enrichedRisks, actions: enrichedActions };
      const next = [completedPlan, ...savedPlans];
      savePlans(next);
      setSavedPlans(next);
      downloadPlanPdf({
        title: plan.title, planType: plan.planType, company: plan.company,
        responsible: plan.responsible,
        risks: enrichedRisks.map((r) => ({
          type: r.type, description: r.description, location: r.location,
          severity: r.severity, probability: r.probability, classification: r.classification,
          severityNum: r.severityNum, probabilityNum: r.probabilityNum, expanded: r.expanded,
        })),
        actions: enrichedActions,
      });
      toast.success('Plano salvo e PDF baixado!');
      setView('list');
      setRisks([{ type: '', description: '', location: '' }]);
      setClassified([]);
      setShowPreview(false);
    } finally {
      setGeneratingPdf(false);
    }
  };

  const handlePreviewExisting = async (plan: SavedPlan) => {
    const imported = (plan as any).importedFile as { url: string; name: string; mime?: string } | undefined;
    if (imported?.url) {
      try {
        const res = await fetch(imported.url);
        if (!res.ok) throw new Error('Falha ao baixar o arquivo importado');
        const blob = await res.blob();
        setPreviewBlob(blob);
        setPreviewName(imported.name || `${plan.planType}-${plan.company.name}.pdf`);
        setShowPreview(true);
      } catch (e: any) {
        toast.error('Não foi possível abrir o PGR importado: ' + (e?.message || ''));
      }
      return;
    }
    const blob = generatePlanPdf({
      title: plan.title, planType: plan.planType, company: plan.company,
      responsible: plan.responsible,
      risks: plan.risks.map((r: any) => ({
        type: r.type, description: r.description, location: r.location,
        severity: r.severity, probability: r.probability, classification: r.classification,
        severityNum: r.severityNum, probabilityNum: r.probabilityNum, expanded: r.expanded,
      })),
      actions: plan.actions,
    });
    setPreviewBlob(blob);
    setPreviewName(`${plan.planType}-${plan.company.name.replace(/\s+/g, '_')}.pdf`);
    setShowPreview(true);
  };

  const handleDelete = (id: string) => {
    const next = savedPlans.filter((p) => p.id !== id);
    savePlans(next);
    setSavedPlans(next);
    toast.success('Plano removido');
  };

  return (
    <div className="min-h-screen bg-background pb-20">
      <header className="sticky top-0 bg-card border-b border-border z-40 px-4 h-14 flex items-center gap-3">
        <button onClick={() => (view === 'create' ? setView('list') : navigate(-1))} className="text-muted-foreground hover:text-foreground">
          <ArrowLeft className="w-5 h-5" />
        </button>
        <h1 className="font-display font-semibold text-foreground flex-1">
          {view === 'list' ? 'Planos de Ação' : 'Novo PGR'}
        </h1>
        {view === 'list' && (
          <Button size="sm" onClick={() => setView('create')}><Plus className="w-4 h-4 mr-1" /> Novo</Button>
        )}
      </header>

      <div className="max-w-2xl mx-auto p-4">
        {view === 'list' && (
          <div className="space-y-4">
            <div className="grid grid-cols-1 gap-2">
              <button onClick={() => setView('create')}
                className="p-3 rounded-xl border border-primary bg-primary/5 hover:bg-primary/10 transition-colors text-left">
                <ClipboardList className="w-5 h-5 text-primary mb-1" />
                <h3 className="font-semibold text-foreground text-sm">PGR</h3>
                <p className="text-[10px] text-muted-foreground mt-0.5">Programa de Gerenciamento de Riscos · NR-1</p>
              </button>
              <button
                onClick={() => fileInputRef.current?.click()}
                disabled={uploadingFile}
                className="p-3 rounded-xl border border-border bg-card hover:bg-muted transition-colors text-left disabled:opacity-60"
              >
                {uploadingFile ? (
                  <Loader2 className="w-5 h-5 text-primary mb-1 animate-spin" />
                ) : (
                  <Upload className="w-5 h-5 text-primary mb-1" />
                )}
                <h3 className="font-semibold text-foreground text-sm">Importar PGR existente</h3>
                <p className="text-[10px] text-muted-foreground mt-0.5">Envie um PDF/DOCX já pronto para anexar e publicar.</p>
              </button>
              <input
                ref={fileInputRef}
                type="file"
                accept=".pdf,.doc,.docx"
                className="hidden"
                onChange={(e) => {
                  const f = e.target.files?.[0];
                  if (f) handleImportPdf(f);
                  e.target.value = '';
                }}
              />
            </div>

            <div className="flex items-center gap-2 mt-6 mb-2">
              <History className="w-4 h-4 text-muted-foreground" />
              <h2 className="text-sm font-semibold text-foreground">Documentos Salvos</h2>
            </div>

            {savedPlans.length === 0 ? (
              <div className="text-center py-12 text-muted-foreground border border-dashed border-border rounded-xl">
                <FileText className="w-8 h-8 mx-auto mb-2 opacity-50" />
                <p className="text-sm">Nenhum plano salvo ainda</p>
              </div>
            ) : (
              <div className="space-y-2">
                {savedPlans.map((plan) => (
                  <motion.div key={plan.id} initial={{ opacity: 0, y: 5 }} animate={{ opacity: 1, y: 0 }}
                    className="p-4 rounded-lg border border-border bg-card">
                    <div className="flex items-start justify-between gap-3">
                      <div className="flex-1 min-w-0">
                        <div className="flex items-center gap-2 flex-wrap">
                          <span className="text-xs font-bold px-2 py-0.5 rounded bg-primary/10 text-primary">{plan.planType}</span>
                          <h3 className="text-sm font-medium text-foreground truncate">{plan.title}</h3>
                        </div>
                        <p className="text-xs text-muted-foreground mt-1">
                          {plan.risks.length} riscos · {plan.actions.length} ações ·{' '}
                          {formatDistanceToNow(new Date(plan.createdAt), { locale: ptBR, addSuffix: true })}
                        </p>
                      </div>
                      <div className="flex gap-1 shrink-0">
                        <button onClick={() => handlePreviewExisting(plan)}
                          className="p-2 rounded-lg hover:bg-muted text-muted-foreground hover:text-foreground" title="Visualizar PDF">
                          <Eye className="w-4 h-4" />
                        </button>
                        <button
                          onClick={() => openPublishDialog(plan)}
                          disabled={publishingId === plan.id}
                          className="p-2 rounded-lg hover:bg-muted text-muted-foreground hover:text-primary disabled:opacity-50"
                          title="Publicar no feed"
                        >
                          {publishingId === plan.id
                            ? <Loader2 className="w-4 h-4 animate-spin" />
                            : <Send className="w-4 h-4" />}
                        </button>
                        <button onClick={() => handleDelete(plan.id)}
                          className="p-2 rounded-lg hover:bg-muted text-muted-foreground hover:text-destructive" title="Excluir">
                          <Trash2 className="w-4 h-4" />
                        </button>
                      </div>
                    </div>
                  </motion.div>
                ))}
              </div>
            )}
          </div>
        )}

        {view === 'create' && (
          <div className="space-y-4">
            {!profile?.company && (
              <div className="p-3 rounded-lg bg-accent/10 border border-accent/30 text-xs text-accent-foreground">
                ⚠️ Complete os dados da empresa em "Editar Perfil" para um documento completo.
              </div>
            )}

            <div className="bg-card border border-border rounded-xl p-4 space-y-4">
              <div>
                <h3 className="font-semibold text-foreground">Riscos Identificados</h3>
                <p className="text-xs text-muted-foreground mt-1">A IA classifica em escala 1-5 (Severidade × Probabilidade).</p>
              </div>

              {risks.map((risk, i) => (
                <div key={i} className="border border-border rounded-lg p-3 space-y-2 bg-muted/30">
                  <div className="flex items-center justify-between">
                    <span className="text-xs font-medium text-foreground">Risco #{i + 1}</span>
                    {risks.length > 1 && (
                      <button onClick={() => setRisks(risks.filter((_, idx) => idx !== i))} className="text-xs text-destructive hover:underline">
                        Remover
                      </button>
                    )}
                  </div>
                  <Select value={risk.type} onValueChange={(v) => updateRisk(i, 'type', v)}>
                    <SelectTrigger><SelectValue placeholder="Tipo de Risco" /></SelectTrigger>
                    <SelectContent>
                      {RISK_TYPES.map((t) => <SelectItem key={t} value={t}>{t}</SelectItem>)}
                    </SelectContent>
                  </Select>
                  <Input value={risk.description} onChange={(e) => updateRisk(i, 'description', e.target.value)} placeholder="Descrição do risco" />
                  <Input value={risk.location || ''} onChange={(e) => updateRisk(i, 'location', e.target.value)} placeholder="Localização (opcional)" />
                  <div className="space-y-1">
                    <Label className="text-[11px] text-muted-foreground">Foto do risco (opcional — IA analisa visualmente)</Label>
                    {risk.photo_url ? (
                      <div className="relative inline-block">
                        <img src={risk.photo_url} alt="Risco" className="w-28 h-28 object-cover rounded-lg border border-border" />
                        <button
                          type="button"
                          onClick={() => updateRisk(i, 'photo_url', '')}
                          className="absolute -top-2 -right-2 bg-destructive text-destructive-foreground rounded-full p-1 shadow"
                          aria-label="Remover foto"
                        >
                          <X className="w-3 h-3" />
                        </button>
                      </div>
                    ) : (
                      <label className="flex items-center gap-2 px-3 py-2 border border-dashed border-border rounded-lg text-xs text-muted-foreground cursor-pointer hover:bg-muted/40 w-fit">
                        {uploadingPhoto === i
                          ? <Loader2 className="w-4 h-4 animate-spin" />
                          : <Camera className="w-4 h-4" />}
                        <span>{uploadingPhoto === i ? 'Enviando...' : 'Anexar foto'}</span>
                        <input
                          type="file"
                          accept="image/*"
                          className="hidden"
                          onChange={(e) => {
                            const f = e.target.files?.[0];
                            if (f) handlePhotoUpload(i, f);
                            e.target.value = '';
                          }}
                        />
                      </label>
                    )}
                  </div>
                </div>
              ))}

              <Button variant="outline" size="sm" onClick={() => setRisks([...risks, { type: '', description: '', location: '' }])} className="w-full">
                <Plus className="w-4 h-4 mr-1" /> Adicionar Risco
              </Button>
            </div>

            <Button onClick={runClassification} disabled={classifying || validRisks.length === 0} className="w-full">
              {classifying ? (
                <><Loader2 className="w-4 h-4 mr-1 animate-spin" /> Classificando com IA...</>
              ) : (
                <><Sparkles className="w-4 h-4 mr-1" /> Classificar Riscos com IA</>
              )}
            </Button>

            <AnimatePresence>
              {classified.length > 0 && (
                <motion.div initial={{ opacity: 0, height: 0 }} animate={{ opacity: 1, height: 'auto' }} className="space-y-3">
                  <h3 className="font-semibold text-foreground text-sm">Matriz de Risco 5×5</h3>
                  <div className="bg-card border border-border rounded-xl p-3">
                    <RiskMatrix5x5
                      markers={classified.map((r) => ({ severity: r.severityNum, probability: r.probabilityNum }))}
                    />
                  </div>

                  <h3 className="font-semibold text-foreground text-sm">Riscos Classificados</h3>
                  {classified.map((r, i) => {
                    const score = r.severityNum * r.probabilityNum;
                    const lvl = scoreToLevel(score);
                    return (
                      <div key={i} className={`border rounded-lg p-3 space-y-2 ${levelColor(lvl)}`}>
                        <div className="flex items-center justify-between">
                          <span className="text-xs font-bold">{r.type}</span>
                          <span className="text-xs px-2 py-0.5 rounded-full border bg-background/50">
                            S{r.severityNum} × P{r.probabilityNum} = {score} · {lvl}
                          </span>
                        </div>
                        <p className="text-sm">{r.description}</p>
                        <div className="grid grid-cols-2 gap-2">
                          <div>
                            <Label className="text-[11px]">Severidade</Label>
                            <Select value={String(r.severityNum)} onValueChange={(v) => updateClassifiedNum(i, 'severityNum', Number(v))}>
                              <SelectTrigger className="h-8 text-xs"><SelectValue /></SelectTrigger>
                              <SelectContent>
                                {SEVERITY_5.map((s) => (
                                  <SelectItem key={s.value} value={String(s.value)}>{s.value} · {s.label}</SelectItem>
                                ))}
                              </SelectContent>
                            </Select>
                          </div>
                          <div>
                            <Label className="text-[11px]">Probabilidade</Label>
                            <Select value={String(r.probabilityNum)} onValueChange={(v) => updateClassifiedNum(i, 'probabilityNum', Number(v))}>
                              <SelectTrigger className="h-8 text-xs"><SelectValue /></SelectTrigger>
                              <SelectContent>
                                {PROBABILITY_5.map((p) => (
                                  <SelectItem key={p.value} value={String(p.value)}>{p.value} · {p.label}</SelectItem>
                                ))}
                              </SelectContent>
                            </Select>
                          </div>
                        </div>
                      </div>
                    );
                  })}

                  <div className="grid grid-cols-2 gap-2">
                    <Button onClick={handlePreview} variant="outline">
                      <Eye className="w-4 h-4 mr-1" /> Visualizar PDF
                    </Button>
                    <Button onClick={handleSaveAndDownload}>
                      Salvar & Baixar
                    </Button>
                  </div>
                </motion.div>
              )}
            </AnimatePresence>

          </div>
        )}
      </div>

      <PdfPreview blob={previewBlob} filename={previewName} open={showPreview} onClose={() => setShowPreview(false)} />

      <Dialog open={!!publishingPlan} onOpenChange={(o) => !o && closePublishDialog()}>
        <DialogContent>
          <DialogHeader>
            <DialogTitle>Publicar PGR no feed</DialogTitle>
          </DialogHeader>
          <div className="space-y-3">
            <div>
              <Label className="text-xs">Legenda do post</Label>
              <Textarea
                value={publishCaption}
                onChange={(e) => setPublishCaption(e.target.value)}
                rows={4}
                placeholder="Escreva uma legenda..."
                className="mt-1"
              />
            </div>
            <div className="flex items-center justify-between gap-2 p-3 rounded-lg border border-border bg-muted/30">
              <div className="flex items-center gap-2 min-w-0">
                <FileText className="w-4 h-4 text-primary shrink-0" />
                <span className="text-xs text-foreground truncate">
                  {publishReplaceFile
                    ? publishReplaceFile.name
                    : (publishingPlan as any)?.importedFile?.name || `${publishingPlan?.title || 'PGR'}.pdf`}
                </span>
              </div>
              <Button type="button" variant="outline" size="sm" onClick={() => replaceFileInputRef.current?.click()}>
                Trocar PDF
              </Button>
              <input
                ref={replaceFileInputRef}
                type="file"
                accept=".pdf,.doc,.docx"
                className="hidden"
                onChange={(e) => {
                  const f = e.target.files?.[0];
                  if (f) setPublishReplaceFile(f);
                  e.target.value = '';
                }}
              />
            </div>
          </div>
          <DialogFooter>
            <Button variant="outline" onClick={closePublishDialog} disabled={publishingId === publishingPlan?.id}>
              Cancelar
            </Button>
            <Button onClick={confirmPublish} disabled={publishingId === publishingPlan?.id}>
              {publishingId === publishingPlan?.id
                ? <><Loader2 className="w-4 h-4 mr-1 animate-spin" /> Publicando...</>
                : <><Send className="w-4 h-4 mr-1" /> Publicar</>}
            </Button>
          </DialogFooter>
        </DialogContent>
      </Dialog>

      <BottomNav />
    </div>
  );
};

export default Plans;
