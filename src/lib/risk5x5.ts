// Risk matrix 5x5 (severity × probability) — numeric scale.
// Severity 1-5: Insignificante, Menor, Moderada, Maior, Catastrófica
// Probability 1-5: Rara, Improvável, Possível, Provável, Quase Certa
// Score = sev × prob (1..25)

export const SEVERITY_5 = [
  { value: 1, label: 'Insignificante', desc: 'Sem lesão / sem afastamento' },
  { value: 2, label: 'Menor', desc: 'Primeiros socorros' },
  { value: 3, label: 'Moderada', desc: 'Afastamento curto' },
  { value: 4, label: 'Maior', desc: 'Lesão grave / sequelas' },
  { value: 5, label: 'Catastrófica', desc: 'Morte / invalidez' },
] as const;

export const PROBABILITY_5 = [
  { value: 1, label: 'Rara', desc: 'Pode ocorrer em circunstâncias excepcionais' },
  { value: 2, label: 'Improvável', desc: 'Pode ocorrer ocasionalmente' },
  { value: 3, label: 'Possível', desc: 'Pode ocorrer em algum momento' },
  { value: 4, label: 'Provável', desc: 'Provavelmente ocorrerá' },
  { value: 5, label: 'Quase Certa', desc: 'Inevitável sem controles' },
] as const;

export type RiskLevel = 'Tolerável' | 'Moderado' | 'Substancial' | 'Intolerável';

export const scoreToLevel = (score: number): RiskLevel => {
  if (score >= 16) return 'Intolerável';
  if (score >= 9) return 'Substancial';
  if (score >= 4) return 'Moderado';
  return 'Tolerável';
};

export const levelColor = (level: RiskLevel) => {
  switch (level) {
    case 'Intolerável':
      return 'text-destructive bg-destructive/10 border-destructive/30';
    case 'Substancial':
      return 'text-orange-600 bg-orange-50 border-orange-200 dark:text-orange-400 dark:bg-orange-950/30 dark:border-orange-900';
    case 'Moderado':
      return 'text-yellow-700 bg-yellow-50 border-yellow-200 dark:text-yellow-400 dark:bg-yellow-950/30 dark:border-yellow-900';
    default:
      return 'text-emerald-700 bg-emerald-50 border-emerald-200 dark:text-emerald-400 dark:bg-emerald-950/30 dark:border-emerald-900';
  }
};

// Map textual severity/probability returned by the AI to numeric 1..5
const SEV_MAP: Record<string, number> = {
  'baixo': 2, 'insignificante': 1, 'menor': 2, 'médio': 3, 'medio': 3,
  'moderada': 3, 'moderado': 3, 'alto': 4, 'maior': 4, 'crítico': 5,
  'critico': 5, 'catastrófica': 5, 'catastrofica': 5,
};
const PROB_MAP: Record<string, number> = {
  'rara': 1, 'improvável': 2, 'improvavel': 2, 'possível': 3, 'possivel': 3,
  'provável': 4, 'provavel': 4, 'quase certa': 5, 'quase-certa': 5,
};

export const severityToNumber = (s: string): number => {
  if (!s) return 3;
  return SEV_MAP[s.toLowerCase().trim()] ?? 3;
};
export const probabilityToNumber = (p: string): number => {
  if (!p) return 3;
  return PROB_MAP[p.toLowerCase().trim()] ?? 3;
};
