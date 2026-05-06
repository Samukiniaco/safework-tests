import jsPDF from 'jspdf';
import autoTable from 'jspdf-autotable';
import { scoreToLevel } from '@/lib/risk5x5';
import { PGR_OPTIONAL_SECTIONS } from '@/lib/pgrSections';

export interface PdfRisk {
  type: string;
  description: string;
  location?: string;
  severity?: string;
  probability?: string;
  classification?: string;
  severityNum?: number;
  probabilityNum?: number;
  photo_url?: string;
  expanded?: {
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
  };
}

export interface PdfAction {
  risk: string;
  action: string;
  priority: string;
  deadline: string;
}

export interface PdfCompany {
  name: string;
  cnpj: string;
  cnae?: string;
  address?: string;
  phone?: string;
}

export interface PdfPlanInput {
  title: string;
  planType: 'PGR';
  company: PdfCompany;
  responsible: { name: string; role: string };
  risks: PdfRisk[];
  actions: PdfAction[];
  optionalSections?: string[];
}

const PRIMARY: [number, number, number] = [18, 121, 89];
const PRIMARY_DARK: [number, number, number] = [15, 90, 70];
const PRIMARY_LIGHT: [number, number, number] = [224, 247, 238];
const MUTED: [number, number, number] = [108, 117, 125];
const TEXT: [number, number, number] = [25, 32, 40];
const PAGE = { w: 210, h: 297, left: 14, right: 196, top: 24, bottom: 279 };

const severityLabelToNumber = (severity?: string): number => {
  if (severity === 'Crítico') return 5;
  if (severity === 'Alto') return 4;
  if (severity === 'Médio') return 3;
  if (severity === 'Baixo') return 2;
  return 0;
};

const probabilityLabelToNumber = (probability?: string): number => {
  const values = ['Rara', 'Improvável', 'Possível', 'Provável', 'Quase Certa'];
  const idx = values.indexOf(probability || '');
  return idx >= 0 ? idx + 1 : 0;
};

const riskScore = (risk: PdfRisk): number => {
  const s = risk.severityNum || severityLabelToNumber(risk.severity);
  const p = risk.probabilityNum || probabilityLabelToNumber(risk.probability);
  return s && p ? s * p : 0;
};

const riskLevel = (risk: PdfRisk): string => {
  const score = riskScore(risk);
  return score ? scoreToLevel(score) : risk.classification || '—';
};

const drawHeader = (doc: jsPDF, planType: string) => {
  doc.setFillColor(...PRIMARY_DARK);
  doc.rect(0, 0, PAGE.w, 16, 'F');
  doc.setFillColor(...PRIMARY);
  doc.rect(0, 16, PAGE.w, 1.2, 'F');
  doc.setTextColor(255, 255, 255);
  doc.setFont('helvetica', 'bold');
  doc.setFontSize(10);
  doc.text(`SAFEWORK • ${planType}`, PAGE.left, 10.5);
  doc.setTextColor(...TEXT);
};

const drawFooter = (doc: jsPDF) => {
  doc.setDrawColor(210, 218, 224);
  doc.setLineWidth(0.25);
  doc.line(PAGE.left, 284, PAGE.right, 284);
  doc.setFont('helvetica', 'normal');
  doc.setFontSize(7.5);
  doc.setTextColor(...MUTED);
  doc.text('Documento gerado eletronicamente pelo SafeWork — PGR conforme NR-1/GRO.', 105, 289, { align: 'center' });
  doc.setTextColor(...TEXT);
};

const startContentPage = (doc: jsPDF, planType: string) => {
  doc.addPage();
  drawHeader(doc, planType);
  return PAGE.top;
};

const makeEnsureSpace = (doc: jsPDF, planType: string, yRef: { value: number }) => (need: number) => {
  if (yRef.value + need > PAGE.bottom) {
    drawFooter(doc);
    yRef.value = startContentPage(doc, planType);
  }
};

const sectionTitle = (doc: jsPDF, text: string, y: number): number => {
  doc.setFillColor(...PRIMARY_LIGHT);
  doc.roundedRect(PAGE.left, y - 5.2, PAGE.right - PAGE.left, 8.2, 1.2, 1.2, 'F');
  doc.setDrawColor(...PRIMARY);
  doc.setLineWidth(0.35);
  doc.line(PAGE.left, y - 5.2, PAGE.left, y + 3);
  doc.setFont('helvetica', 'bold');
  doc.setFontSize(11);
  doc.setTextColor(...PRIMARY_DARK);
  doc.text(text, PAGE.left + 3, y);
  doc.setTextColor(...TEXT);
  return y + 7.2;
};

const paragraph = (doc: jsPDF, text: string, y: number, maxWidth = 182): number => {
  doc.setFont('helvetica', 'normal');
  doc.setFontSize(9.2);
  doc.setTextColor(...TEXT);
  const lines = doc.splitTextToSize(text, maxWidth);
  doc.text(lines, PAGE.left, y);
  return y + lines.length * 4.4 + 1.2;
};

const bulletList = (doc: jsPDF, items: string[], y: number): number => {
  doc.setFont('helvetica', 'normal');
  doc.setFontSize(8.8);
  for (const item of items) {
    const lines = doc.splitTextToSize(item, 176);
    doc.setTextColor(...PRIMARY_DARK);
    doc.text('•', PAGE.left + 1, y);
    doc.setTextColor(...TEXT);
    doc.text(lines, PAGE.left + 5, y);
    y += lines.length * 4.1 + 1.2;
  }
  return y;
};

const drawMatrix5x5 = (doc: jsPDF, risks: PdfRisk[], y: number): number => {
  const startX = 62;
  const startY = y;
  const cell = 16;

  doc.setFontSize(7.5);
  doc.setFont('helvetica', 'bold');
  doc.setTextColor(...MUTED);
  doc.text('Severidade →', startX + (5 * cell) / 2, startY - 3.5, { align: 'center' });
  doc.text('Probabilidade ↑', startX - 13, startY + (5 * cell) / 2, { align: 'center', angle: 90 });

  for (let s = 1; s <= 5; s++) doc.text(String(s), startX + (s - 0.5) * cell, startY - 0.5, { align: 'center' });

  for (let row = 0; row < 5; row++) {
    const p = 5 - row;
    doc.text(String(p), startX - 2, startY + (row + 0.6) * cell, { align: 'right' });
    for (let s = 1; s <= 5; s++) {
      const score = s * p;
      const lvl = scoreToLevel(score);
      let fill: [number, number, number] = [220, 252, 231];
      if (lvl === 'Moderado') fill = [254, 249, 195];
      else if (lvl === 'Substancial') fill = [255, 237, 213];
      else if (lvl === 'Intolerável') fill = [254, 226, 226];
      doc.setFillColor(...fill);
      doc.setDrawColor(184, 196, 204);
      doc.rect(startX + (s - 1) * cell, startY + row * cell, cell, cell, 'FD');
      doc.setFont('helvetica', 'normal');
      doc.setFontSize(7.2);
      doc.setTextColor(48, 56, 64);
      doc.text(String(score), startX + (s - 0.5) * cell, startY + (row + 0.6) * cell, { align: 'center' });
    }
  }

  const buckets = new Map<string, number>();
  risks.forEach((r) => {
    const s = r.severityNum || severityLabelToNumber(r.severity);
    const p = r.probabilityNum || probabilityLabelToNumber(r.probability);
    if (s < 1 || s > 5 || p < 1 || p > 5) return;
    const key = `${s}-${p}`;
    buckets.set(key, (buckets.get(key) || 0) + 1);
  });
  buckets.forEach((count, key) => {
    const [s, p] = key.split('-').map(Number);
    const cx = startX + (s - 1) * cell + cell - 3.4;
    const cy = startY + (5 - p) * cell + 3.6;
    doc.setFillColor(...PRIMARY_DARK);
    doc.circle(cx, cy, 2.8, 'F');
    doc.setFontSize(6.6);
    doc.setFont('helvetica', 'bold');
    doc.setTextColor(255, 255, 255);
    doc.text(String(count), cx, cy + 0.75, { align: 'center' });
  });

  doc.setTextColor(...TEXT);
  return startY + 5 * cell + 5;
};

const fieldBlock = (
  doc: jsPDF,
  label: string,
  value: string | undefined,
  yRef: { value: number },
  ensureSpace: (need: number) => void,
) => {
  if (!value) return;
  doc.setFont('helvetica', 'bold');
  doc.setFontSize(8.8);
  doc.setTextColor(...PRIMARY_DARK);
  ensureSpace(5);
  doc.text(label, PAGE.left, yRef.value);
  yRef.value += 4;
  doc.setFont('helvetica', 'normal');
  doc.setFontSize(8.6);
  doc.setTextColor(...TEXT);
  const lines = doc.splitTextToSize(value, 182);
  ensureSpace(lines.length * 4 + 2);
  doc.text(lines, PAGE.left, yRef.value);
  yRef.value += lines.length * 4 + 2;
};

export const generatePlanPdf = (input: PdfPlanInput): Blob => {
  const doc = new jsPDF({ unit: 'mm', format: 'a4' });
  const today = new Date().toLocaleDateString('pt-BR');
  const longTitle = 'PROGRAMA DE GERENCIAMENTO DE RISCOS';

  doc.setFillColor(...PRIMARY_DARK);
  doc.rect(0, 0, 210, 82, 'F');
  doc.setFillColor(...PRIMARY);
  doc.rect(0, 82, 210, 4, 'F');
  doc.setTextColor(255, 255, 255);
  doc.setFont('helvetica', 'bold');
  doc.setFontSize(23);
  doc.text(longTitle, 105, 38, { align: 'center', maxWidth: 182 });
  doc.setFont('helvetica', 'normal');
  doc.setFontSize(13);
  doc.text('Inventário de Riscos • Plano de Ação • Detalhamento Técnico', 105, 55, { align: 'center' });

  doc.setTextColor(...TEXT);
  doc.setFont('helvetica', 'bold');
  doc.setFontSize(13);
  doc.text(input.company.name || 'Empresa não informada', 105, 112, { align: 'center', maxWidth: 180 });
  doc.setFont('helvetica', 'normal');
  doc.setFontSize(9.5);
  doc.text(`CNPJ: ${input.company.cnpj || '—'}`, 105, 121, { align: 'center' });
  if (input.company.cnae) doc.text(`CNAE: ${input.company.cnae}`, 105, 127, { align: 'center' });
  if (input.company.address) doc.text(input.company.address, 105, 134, { align: 'center', maxWidth: 178 });

  doc.setFillColor(...PRIMARY_LIGHT);
  doc.roundedRect(32, 166, 146, 36, 2, 2, 'F');
  doc.setFont('helvetica', 'bold');
  doc.setTextColor(...PRIMARY_DARK);
  doc.text('Resumo do levantamento', 105, 176, { align: 'center' });
  doc.setFont('helvetica', 'normal');
  doc.setTextColor(...TEXT);
  doc.text(`${input.risks.length} risco(s) avaliados • ${input.actions.length} ação(ões) propostas`, 105, 185, { align: 'center' });
  doc.text(`Emissão: ${today} • Validade sugerida: ${new Date(Date.now() + 365 * 86400000).toLocaleDateString('pt-BR')}`, 105, 193, { align: 'center' });

  doc.setFontSize(8.8);
  doc.setTextColor(...MUTED);
  doc.text('Responsável pela elaboração/geração:', 105, 246, { align: 'center' });
  doc.setTextColor(...TEXT);
  doc.setFont('helvetica', 'bold');
  doc.text(input.responsible.name || '—', 105, 253, { align: 'center' });
  doc.setFont('helvetica', 'normal');
  doc.text(input.responsible.role || 'Responsável Técnico', 105, 259, { align: 'center' });

  let y = startContentPage(doc, input.planType);
  const yRef = { value: y };
  const ensureSpace = makeEnsureSpace(doc, input.planType, yRef);

  yRef.value = sectionTitle(doc, '1. APRESENTAÇÃO E OBJETIVO', yRef.value);
  yRef.value = paragraph(doc, `Este PGR consolida o Gerenciamento de Riscos Ocupacionais da empresa ${input.company.name || 'informada'}, contemplando identificação de perigos, avaliação de riscos, inventário, plano de ação e critérios de acompanhamento conforme NR-1. O conteúdo foi estruturado automaticamente a partir dos riscos adicionados e suas respectivas classificações.` , yRef.value);
  yRef.value = paragraph(doc, 'O documento deve ser validado em campo por responsável competente, complementado por medições técnicas quando exigidas e revisado sempre que houver mudanças de processo, layout, máquinas, matérias-primas, acidentes/incidentes ou novas exigências legais.', yRef.value);

  ensureSpace(45);
  yRef.value = sectionTitle(doc, '2. DADOS DA EMPRESA', yRef.value + 2);
  autoTable(doc, {
    startY: yRef.value,
    theme: 'grid',
    margin: { left: PAGE.left, right: PAGE.left },
    headStyles: { fillColor: PRIMARY as any, textColor: 255, fontSize: 8.8 },
    styles: { fontSize: 8.8, cellPadding: 2.2, valign: 'top', textColor: TEXT as any },
    body: [
      ['Razão Social', input.company.name || '—'],
      ['CNPJ', input.company.cnpj || '—'],
      ['CNAE', input.company.cnae || '—'],
      ['Endereço', input.company.address || '—'],
      ['Telefone', input.company.phone || '—'],
      ['Responsável informado', `${input.responsible.name || '—'} — ${input.responsible.role || '—'}`],
    ],
    columnStyles: { 0: { fontStyle: 'bold', cellWidth: 48, fillColor: PRIMARY_LIGHT as any } },
  });
  yRef.value = (doc as any).lastAutoTable.finalY + 6;

  ensureSpace(72);
  yRef.value = sectionTitle(doc, '3. METODOLOGIA DE AVALIAÇÃO', yRef.value);
  yRef.value = paragraph(doc, 'A classificação utiliza matriz 5×5: Severidade de 1 a 5 e Probabilidade de 1 a 5, com pontuação calculada por S×P. Faixas: 1–3 Tolerável; 4–8 Moderado; 9–15 Substancial; 16–25 Intolerável. A IA considera tipo do risco, descrição, local informado e foto anexada quando disponível.', yRef.value);
  yRef.value = drawMatrix5x5(doc, input.risks, yRef.value + 5);
  yRef.value = paragraph(doc, 'Os marcadores indicam a quantidade de riscos em cada célula da matriz. A priorização do plano de ação considera o nível de risco, urgência legal, número de trabalhadores expostos e viabilidade de controle.', yRef.value, 180);

  ensureSpace(58);
  yRef.value = sectionTitle(doc, '4. INVENTÁRIO DE RISCOS OCUPACIONAIS', yRef.value + 1);
  autoTable(doc, {
    startY: yRef.value,
    theme: 'striped',
    margin: { left: PAGE.left, right: PAGE.left },
    headStyles: { fillColor: PRIMARY as any, textColor: 255, fontSize: 7.8 },
    styles: { fontSize: 7.8, cellPadding: 1.8, valign: 'top', overflow: 'linebreak', textColor: TEXT as any },
    alternateRowStyles: { fillColor: [248, 250, 249] },
    head: [['#', 'Tipo', 'Descrição / Perigo', 'Local', 'S', 'P', 'Score', 'Nível']],
    body: input.risks.map((r, i) => {
      const s = r.severityNum || severityLabelToNumber(r.severity);
      const p = r.probabilityNum || probabilityLabelToNumber(r.probability);
      const score = riskScore(r);
      return [String(i + 1), r.type, r.description, r.location || '—', s || '—', p || '—', score || '—', riskLevel(r)];
    }),
    columnStyles: {
      0: { cellWidth: 7, halign: 'center' },
      1: { cellWidth: 21 },
      2: { cellWidth: 64 },
      3: { cellWidth: 30 },
      4: { cellWidth: 8, halign: 'center' },
      5: { cellWidth: 8, halign: 'center' },
      6: { cellWidth: 12, halign: 'center' },
      7: { cellWidth: 30 },
    },
  });
  yRef.value = (doc as any).lastAutoTable.finalY + 6;

  ensureSpace(55);
  yRef.value = sectionTitle(doc, '5. PLANO DE AÇÃO CONSOLIDADO', yRef.value);
  autoTable(doc, {
    startY: yRef.value,
    theme: 'grid',
    margin: { left: PAGE.left, right: PAGE.left },
    headStyles: { fillColor: PRIMARY as any, textColor: 255, fontSize: 7.8 },
    styles: { fontSize: 7.7, cellPadding: 1.9, valign: 'top', overflow: 'linebreak', textColor: TEXT as any },
    head: [['#', 'Risco', 'Medida recomendada', 'Prioridade', 'Prazo']],
    body: input.actions.map((a, i) => [String(i + 1), a.risk, a.action, a.priority, a.deadline]),
    columnStyles: { 0: { cellWidth: 7 }, 1: { cellWidth: 45 }, 2: { cellWidth: 86 }, 3: { cellWidth: 21 }, 4: { cellWidth: 23 } },
  });
  yRef.value = (doc as any).lastAutoTable.finalY + 6;

  yRef.value = sectionTitle(doc, '6. DETALHAMENTO TÉCNICO POR RISCO', yRef.value);
  input.risks.forEach((risk, idx) => {
    const score = riskScore(risk);
    ensureSpace(20);
    doc.setFillColor(248, 252, 250);
    doc.setDrawColor(...PRIMARY);
    doc.roundedRect(PAGE.left, yRef.value - 4, 182, 11, 1.5, 1.5, 'FD');
    doc.setFont('helvetica', 'bold');
    doc.setFontSize(9.4);
    doc.setTextColor(...PRIMARY_DARK);
    doc.text(`${idx + 1}. ${risk.type} — ${riskLevel(risk)}${score ? ` (score ${score})` : ''}`, PAGE.left + 2, yRef.value + 2.4);
    yRef.value += 11;
    yRef.value = paragraph(doc, `Descrição: ${risk.description}${risk.location ? ` | Local: ${risk.location}` : ''}. Severidade: ${risk.severity || '—'}; Probabilidade: ${risk.probability || '—'}. ${risk.photo_url ? 'Foto do risco considerada na avaliação multimodal.' : ''}`, yRef.value, 180);
    if (risk.expanded) {
      fieldBlock(doc, 'Fontes geradoras:', risk.expanded.sources, yRef, ensureSpace);
      fieldBlock(doc, 'Caracterização da exposição:', risk.expanded.exposure, yRef, ensureSpace);
      fieldBlock(doc, 'Controles existentes / esperados:', risk.expanded.existing_controls, yRef, ensureSpace);
      fieldBlock(doc, 'EPIs recomendados:', risk.expanded.recommended_epi, yRef, ensureSpace);
      fieldBlock(doc, 'Plano de ação detalhado:', risk.expanded.action_plan, yRef, ensureSpace);
      fieldBlock(doc, 'Cronograma:', risk.expanded.schedule, yRef, ensureSpace);
      fieldBlock(doc, 'Responsáveis:', risk.expanded.responsible, yRef, ensureSpace);
      fieldBlock(doc, 'Monitoramento e indicadores:', risk.expanded.monitoring, yRef, ensureSpace);
      fieldBlock(doc, 'Treinamentos:', risk.expanded.training, yRef, ensureSpace);
      fieldBlock(doc, 'Referências normativas:', risk.expanded.legal_refs, yRef, ensureSpace);
    } else {
      yRef.value = paragraph(doc, 'Detalhamento não retornado pela IA. Recomenda-se complementar com avaliação técnica de campo e evidências documentais.', yRef.value);
    }
    ensureSpace(4);
    doc.setDrawColor(220, 226, 230);
    doc.line(PAGE.left, yRef.value, PAGE.right, yRef.value);
    yRef.value += 5;
  });

  let sectionNum = 7;
  for (const sec of PGR_OPTIONAL_SECTIONS) {
    ensureSpace(30);
    yRef.value = sectionTitle(doc, `${sectionNum}. ${sec.title}`, yRef.value + 1);
    yRef.value = bulletList(doc, sec.body, yRef.value);
    yRef.value += 2;
    sectionNum++;
  }

  ensureSpace(42);
  yRef.value = sectionTitle(doc, `${sectionNum}. CONSIDERAÇÕES FINAIS E ASSINATURAS`, yRef.value + 1);
  yRef.value = paragraph(doc, 'Este PGR deve permanecer disponível aos trabalhadores, representantes legais e fiscalização. As ações propostas devem possuir responsáveis, prazos, evidências de execução e verificação de eficácia. A ausência de evidências deve ser tratada como pendência de gestão.', yRef.value);
  ensureSpace(36);
  yRef.value += 18;
  doc.setLineWidth(0.3);
  doc.setDrawColor(...MUTED);
  doc.line(26, yRef.value, 92, yRef.value);
  doc.line(118, yRef.value, 184, yRef.value);
  doc.setFont('helvetica', 'normal');
  doc.setFontSize(8.2);
  doc.text('Responsável Técnico / Elaboração', 59, yRef.value + 5, { align: 'center' });
  doc.text(input.responsible.name || '—', 59, yRef.value + 10, { align: 'center', maxWidth: 64 });
  doc.text('Empregador / Representante Legal', 151, yRef.value + 5, { align: 'center' });
  doc.text(input.company.name || '—', 151, yRef.value + 10, { align: 'center', maxWidth: 64 });
  drawFooter(doc);

  const totalPages = doc.getNumberOfPages();
  for (let i = 2; i <= totalPages; i++) {
    doc.setPage(i);
    drawHeader(doc, input.planType);
    doc.setFont('helvetica', 'normal');
    doc.setFontSize(8.3);
    doc.setTextColor(255, 255, 255);
    doc.text(`Página ${i - 1} de ${totalPages - 1}`, PAGE.right, 10.5, { align: 'right' });
    doc.setTextColor(...TEXT);
  }

  return doc.output('blob');
};

export const downloadPlanPdf = (input: PdfPlanInput) => {
  const blob = generatePlanPdf(input);
  const url = URL.createObjectURL(blob);
  const a = document.createElement('a');
  a.href = url;
  a.download = `${input.planType}-${input.company.name.replace(/\s+/g, '_')}-${Date.now()}.pdf`;
  document.body.appendChild(a);
  a.click();
  document.body.removeChild(a);
  setTimeout(() => URL.revokeObjectURL(url), 1000);
};
