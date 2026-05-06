import { supabase } from '@/integrations/supabase/client';

export const RISK_TYPES = ['Físico', 'Químico', 'Biológico', 'Ergonômico', 'Mecânico/Acidente'] as const;
export const SEVERITY_LEVELS = ['Baixo', 'Médio', 'Alto', 'Crítico'] as const;
export const PROBABILITY_LEVELS = ['Rara', 'Improvável', 'Possível', 'Provável', 'Quase Certa'] as const;

export interface RiskInput {
  type: string;
  description: string;
  location?: string;
  photo_url?: string;
}

export interface RiskClassified extends RiskInput {
  severity: string;
  probability: string;
  classification: string;
  rationale?: string;
  severityNum?: number;
  probabilityNum?: number;
  expanded?: PgrSections;
}

export interface ActionItem {
  risk: string;
  action: string;
  priority: string;
  deadline: string;
}

export interface PgrSections {
  sources: string;
  exposure: string;
  existing_controls: string;
  recommended_epi: string;
  action_plan: string;
  schedule: string;
  responsible: string;
  monitoring: string;
  training: string;
  legal_refs: string;
}

const severityToNumber = (severity: string): number => {
  if (severity === 'Crítico') return 5;
  if (severity === 'Alto') return 4;
  if (severity === 'Médio') return 3;
  return 2;
};

const probabilityToNumber = (probability: string): number => {
  const idx = PROBABILITY_LEVELS.findIndex((p) => p === probability);
  return idx >= 0 ? idx + 1 : 3;
};

export const buildFallbackPgrSections = (risk: RiskInput & Partial<RiskClassified>): PgrSections => {
  const local = risk.location || 'setor informado no levantamento';
  const level = risk.classification || 'risco a controlar';
  const severity = risk.severity || 'não informada';
  const probability = risk.probability || 'não informada';

  return {
    sources: `Fonte geradora principal: ${risk.description}. O perigo está associado ao tipo ${risk.type}, no local ${local}, podendo envolver condições inseguras, exposição operacional, falhas de organização do trabalho, ausência de barreiras e variações de rotina.`,
    exposure: `Exposição caracterizada como ${probability}, com severidade potencial ${severity} e classificação ${level}. Devem ser considerados trabalhadores próprios, terceiros e visitantes que executem ou circulem próximos à atividade, frequência da tarefa, duração da jornada e proximidade com a fonte de risco.`,
    existing_controls: 'Verificar em campo a existência e eficácia de EPCs, proteções físicas, sinalização, procedimentos operacionais, permissões de trabalho, inspeções, manutenção preventiva, supervisão e registros de treinamento. Controles informais ou sem evidência documental devem ser tratados como insuficientes.',
    recommended_epi: `Selecionar EPIs compatíveis com ${risk.type}, com CA válido, treinamento de uso, higienização, guarda e substituição. A indicação final deve observar avaliação técnica local e não substitui medidas coletivas.`,
    action_plan: `Aplicar hierarquia de controles: eliminar ou reduzir a fonte do risco; substituir métodos, materiais ou equipamentos quando possível; instalar EPCs e barreiras de engenharia; formalizar procedimento seguro; sinalizar e restringir acesso; treinar envolvidos; fiscalizar uso de EPI apenas como complemento. Priorizar ações conforme classificação ${level}.`,
    schedule: 'Imediato: conter exposições críticas e comunicar responsáveis. Até 7 dias: implementar controles provisórios e sinalização. Até 30 dias: concluir controles definitivos prioritários e treinamento. Até 90 dias: auditar eficácia e registrar evidências no PGR.',
    responsible: 'Responsáveis sugeridos: empregador ou representante legal, gestor da área, profissional de SST/SESMT quando houver, CIPA ou designado, manutenção e RH/treinamento conforme natureza da ação.',
    monitoring: 'Monitorar por inspeções periódicas, indicadores de incidentes/quase acidentes, evidências fotográficas, medições ambientais quando aplicável, registros de manutenção, listas de presença e verificação de eficácia após implantação das medidas.',
    training: 'Treinamento inicial antes da exposição, reciclagem quando houver mudança de processo/equipamento, retorno de afastamento, ocorrência de acidente/incidente ou periodicidade prevista em NR específica.',
    legal_refs: 'Referências mínimas: NR-1 (GRO/PGR), NR-6 (EPI), NR-7 (PCMSO), NR-9 quando aplicável a agentes ambientais, NR-17 para ergonomia e normas específicas conforme o risco identificado, como NR-10, NR-11, NR-12, NR-15, NR-16, NR-20, NR-23, NR-32, NR-33 e NR-35.',
  };
};

export const classifyRiskWithAI = async (risk: RiskInput): Promise<RiskClassified> => {
  const { data, error } = await supabase.functions.invoke('classify-risk', {
    body: { type: risk.type, description: risk.description, location: risk.location, photo_url: risk.photo_url },
  });
  if (error) throw error;
  if (data?.error) throw new Error(data.error);
  return {
    ...risk,
    severity: data.severity,
    probability: data.probability,
    classification: data.classification,
    rationale: data.rationale,
    severityNum: severityToNumber(data.severity),
    probabilityNum: probabilityToNumber(data.probability),
  };
};

export const expandRiskForPgr = async (risk: RiskClassified): Promise<PgrSections> => {
  const { data, error } = await supabase.functions.invoke('expand-risk-pgr', {
    body: {
      type: risk.type,
      description: risk.description,
      location: risk.location,
      photo_url: risk.photo_url,
    },
  });
  if (error) throw error;
  if (data?.error) throw new Error(data.error);
  return data.sections as PgrSections;
};

const ACTION_MAP: Record<string, Record<string, { action: string; deadline: string }>> = {
  'Físico': {
    'Crítico': { action: 'Interromper atividades imediatamente. Isolar a área e implementar barreiras físicas. Fornecer EPIs reforçados e realizar treinamento emergencial conforme NR-6.', deadline: '24 horas' },
    'Alto': { action: 'Instalar proteções coletivas (EPC). Revisar EPIs e substituir se necessário. Realizar medições ambientais (ruído, calor, vibração) conforme NR-15.', deadline: '7 dias' },
    'Médio': { action: 'Monitorar níveis de exposição periodicamente. Manter programa de manutenção preventiva. Capacitar equipe sobre uso correto de EPIs.', deadline: '30 dias' },
    'Baixo': { action: 'Manter controles existentes. Incluir no programa de inspeções de rotina. Documentar no PGR.', deadline: '90 dias' },
  },
  'Químico': {
    'Crítico': { action: 'Evacuar a área afetada. Substituir substância por alternativa menos nociva. Implementar sistema de ventilação de emergência. Acionar Plano de Atendimento a Emergências.', deadline: '24 horas' },
    'Alto': { action: 'Instalar sistema de exaustão local (SVE). Fornecer EPIs específicos (respiradores PFF2/PFF3, luvas químicas). Disponibilizar FISPQ acessível e treinar equipe.', deadline: '7 dias' },
    'Médio': { action: 'Realizar monitoramento biológico dos trabalhadores expostos conforme NR-7. Revisar procedimentos de manuseio e armazenamento.', deadline: '30 dias' },
    'Baixo': { action: 'Manter fichas de segurança (FISPQ) atualizadas. Treinar equipe sobre riscos químicos anualmente.', deadline: '90 dias' },
  },
  'Biológico': {
    'Crítico': { action: 'Isolar área contaminada. Fornecer vacinação imediata. Implementar protocolo de descontaminação conforme NR-32. Notificar autoridades sanitárias.', deadline: '24 horas' },
    'Alto': { action: 'Reforçar protocolo de higienização. Fornecer EPIs biológicos (máscaras N95, luvas, aventais). Atualizar cartão vacinal dos trabalhadores expostos.', deadline: '7 dias' },
    'Médio': { action: 'Implementar programa de vacinação completo. Realizar treinamento sobre biossegurança e descarte de materiais perfurocortantes.', deadline: '30 dias' },
    'Baixo': { action: 'Manter programa de limpeza e desinfecção. Monitorar condições sanitárias mensalmente.', deadline: '90 dias' },
  },
  'Ergonômico': {
    'Crítico': { action: 'Redesenhar posto de trabalho imediatamente. Implementar rodízio de tarefas. Afastar trabalhadores com sintomas para avaliação médica conforme NR-17.', deadline: '48 horas' },
    'Alto': { action: 'Realizar Análise Ergonômica do Trabalho (AET). Adquirir mobiliário ergonômico. Implementar pausas programadas e ginástica laboral.', deadline: '15 dias' },
    'Médio': { action: 'Implementar ginástica laboral. Orientar sobre postura correta. Avaliar carga de trabalho e ritmo.', deadline: '30 dias' },
    'Baixo': { action: 'Manter programa de ergonomia. Realizar avaliações periódicas dos postos de trabalho.', deadline: '90 dias' },
  },
  'Mecânico/Acidente': {
    'Crítico': { action: 'Interditar equipamento/área imediatamente. Instalar proteções mecânicas. Bloquear energia (LOTO - NR-12). Treinar equipe de emergência.', deadline: '24 horas' },
    'Alto': { action: 'Instalar dispositivos de segurança (sensores, grades, intertravamentos) conforme NR-12. Revisar procedimentos operacionais e sinalizar áreas de risco.', deadline: '7 dias' },
    'Médio': { action: 'Implementar programa de manutenção preventiva. Revisar sinalização de segurança e demarcação de áreas.', deadline: '30 dias' },
    'Baixo': { action: 'Manter inspeções periódicas. Reforçar uso de EPIs nas operações com risco mecânico.', deadline: '90 dias' },
  },
};

export const generateActionPlan = (risks: RiskClassified[]): ActionItem[] => {
  return risks
    .filter((r) => r.type && r.description)
    .map((r) => {
      const severity = r.severity || 'Baixo';
      const typeActions = ACTION_MAP[r.type] || ACTION_MAP['Físico'];
      const plan = typeActions[severity] || typeActions['Baixo'];
      let priority = 'Baixa';
      if (severity === 'Crítico') priority = 'Urgente';
      else if (severity === 'Alto') priority = 'Alta';
      else if (severity === 'Médio') priority = 'Média';
      return {
        risk: `${r.type}: ${r.description}`,
        action: plan.action,
        priority,
        deadline: plan.deadline,
      };
    });
};

export const getClassificationColor = (classification: string) => {
  if (classification === 'Intolerável') return 'text-destructive bg-destructive/10 border-destructive/30';
  if (classification === 'Substancial') return 'text-orange-600 bg-orange-50 border-orange-200 dark:text-orange-400 dark:bg-orange-950/30 dark:border-orange-900';
  if (classification === 'Moderado') return 'text-yellow-700 bg-yellow-50 border-yellow-200 dark:text-yellow-400 dark:bg-yellow-950/30 dark:border-yellow-900';
  return 'text-emerald-700 bg-emerald-50 border-emerald-200 dark:text-emerald-400 dark:bg-emerald-950/30 dark:border-emerald-900';
};
