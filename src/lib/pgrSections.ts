export interface PgrSectionContent {
  id: string;
  title: string;
  body: string[];
}

export const PGR_OPTIONAL_SECTIONS: PgrSectionContent[] = [
  {
    id: 'definitions',
    title: 'DEFINIÇÕES (NR-1)',
    body: [
      'Risco ocupacional: combinação da probabilidade de ocorrer lesão ou agravo à saúde pelo trabalho e a severidade dessa lesão ou agravo.',
      'Perigo: fonte com potencial de causar lesão ou agravo à saúde.',
      'Medidas de prevenção: ações com o objetivo de eliminar, reduzir ou controlar os riscos ocupacionais, incluindo medidas de proteção coletiva, administrativas e de proteção individual.',
      'GRO – Gerenciamento de Riscos Ocupacionais: processo que abrange antecipação, reconhecimento, avaliação e controle dos riscos.',
      'PGR – Programa de Gerenciamento de Riscos: documento(s) que materializa(m) o GRO da organização, contendo, no mínimo, o inventário de riscos e o plano de ação.',
    ],
  },
  {
    id: 'responsibilities',
    title: 'RESPONSABILIDADES',
    body: [
      'Empregador: garantir as condições de SST, fornecer informações e treinamentos, custear o programa, designar profissionais qualificados e elaborar/atualizar o PGR.',
      'Trabalhadores: cumprir as disposições legais e regulamentares de SST, colaborar com o empregador, comunicar situações de risco e usar corretamente os EPIs/EPCs.',
      'SESMT (quando aplicável): apoiar o empregador na execução do GRO, elaborar laudos e treinamentos, emitir ART quando exigido.',
      'CIPA / Designado: identificar riscos, propor melhorias e fiscalizar o cumprimento das medidas de controle.',
    ],
  },
  {
    id: 'investigation',
    title: 'INVESTIGAÇÃO DE ACIDENTES E INCIDENTES',
    body: [
      'Todo acidente ou incidente de trabalho deve ser comunicado em até 24 horas ao SESMT/RH e investigado para identificar suas causas e prevenir reincidência.',
      'Procedimento: 1) atendimento imediato à vítima; 2) preservação do local; 3) coleta de depoimentos; 4) emissão de CAT (em até 24h); 5) análise de causas (5 Porquês / Ishikawa); 6) plano de ação corretiva.',
      'Os relatórios de investigação devem ser arquivados por, no mínimo, 20 anos e considerados na revisão deste PGR.',
    ],
  },
  {
    id: 'cipa',
    title: 'CIPA / DESIGNADO',
    body: [
      'Composição conforme NR-5 e dimensionamento do Quadro I, considerando o CNAE e o número de empregados.',
      'Atribuições: identificar riscos, elaborar mapa de riscos, divulgar informações de SST, participar das investigações de acidentes e propor melhorias.',
      'Reuniões mensais ordinárias e extraordinárias quando necessário, com atas formalizadas.',
      'No caso de empresas que não constituem CIPA, designado treinado conforme NR-5, item 5.6.4.',
    ],
  },
  {
    id: 'training',
    title: 'TREINAMENTOS OBRIGATÓRIOS',
    body: [
      'Integração de SST para novos colaboradores (NR-1).',
      'Treinamentos específicos por NR aplicável (NR-6 EPI, NR-10 elétrica, NR-11 movimentação de cargas, NR-12 máquinas, NR-17 ergonomia, NR-33 espaços confinados, NR-35 trabalho em altura).',
      'Reciclagem nos prazos definidos por cada NR.',
      'Registros de presença, conteúdo programático e avaliação devem ser arquivados.',
    ],
  },
  {
    id: 'review',
    title: 'CRONOGRAMA DE REVISÃO',
    body: [
      'Revisão ordinária: anualmente.',
      'Revisão extraordinária quando: ocorrer acidente ou doença ocupacional grave; houver alteração significativa de processo, layout, equipamentos ou matérias-primas; surgirem novas exigências legais; resultados das avaliações indicarem necessidade.',
      'O histórico de revisões deve ser mantido junto a este documento.',
    ],
  },
];