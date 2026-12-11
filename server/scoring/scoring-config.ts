/**
 * Configuração central: pesos dos campos, tetos, penalidades e bônus
 * Versão v1.0.0
 */

import {
  ScoreConfiguration,
  FieldStatus,
  STATUS_COVERAGE_MULTIPLIERS,
  STATUS_EVIDENCE_MULTIPLIERS,
  SOURCE_TYPE_WEIGHTS,
} from "./scoring-types";

// ============================================================================
// LISTA OFICIAL DE CAMPOS E PESOS
// ============================================================================

export const FIELD_WEIGHTS: Record<string, number> = {
  // CAMPOS BÁSICOS (peso 1)
  nome_completo: 1,
  full_name: 1,
  display_name: 1,
  data_nascimento: 1,
  naturalidade_municipio: 1,
  naturalidade_estado: 1,
  estado_nascimento: 1,
  nacionalidade: 1,
  genero: 1,
  estado_civil: 1,

  // FILIAÇÃO E PARTIDO (peso 1)
  filiacao_atual: 1,
  partido_sigla: 1,
  partido_nome: 1,
  regiao: 1,

  // DADOS POLÍTICOS PRINCIPAIS (peso 2)
  cargo_principal: 2,
  historico_politico: 2,

  // DESEMPENHO E VOTAÇÃO (peso 3-4)
  desempenho_eleitoral: 4,
  votos_recebidos: 3,
  presenca_plenario_percentual: 3,
  votacoes_comportamento: 4,
  discursos_pronunciados: 3,

  // BACKGROUND E OCUPAÇÃO (peso 2)
  ocupacoes_anteriores: 2,
  historico_profissional: 2,
  formacao_academica: 1,

  // PATRIMÔNIO E FINANÇAS (peso 5 - CRÍTICO)
  patrimonio_tse: 5,
  patrimonio_declarado: 5,
  bens_declarados: 5,
  variacao_patrimonial: 4,

  // DOAÇÕES E FINANCIAMENTO (peso 4)
  doacoes_recebidas: 4,
  doacoes_campanha: 4,
  doadores_principais: 3,

  // RELACIONAMENTOS (peso 2-4)
  empresas_ligadas: 4,
  empresas_fachada: 4,
  familiares_ligados: 2,
  familiares_cargo_publico: 2,
  conflito_interesse: 4,

  // GESTÃO PÚBLICA (peso 5 - CRÍTICO)
  contratos_publicos: 5,
  licitacoes_vencidas: 5,
  uso_verba_publica: 5,
  despesas_gabinete: 3,
  custeio_campainha: 3,

  // INTEGRIDADE LEGAL (peso 5 - CRÍTICO)
  processos_judiciais: 5,
  investigacoes_abertas: 5,
  condenacoes: 5,
  inquéritos: 4,
  ações_civis: 4,

  // RISCO REPUTACIONAL (peso 3-5)
  movimentacoes_suspeitas: 5,
  noticias_negativas: 3,
  alertas_publ: 3,
  denuncias: 4,
  privilégios_regalias: 3,

  // REDE E PROXIMIDADE (peso 1-2)
  endereco_contato: 1,
  email_contato: 1,
  telefone_contato: 1,

  // REDES SOCIAIS (peso 1)
  instagram_url: 1,
  facebook_url: 1,
  twitter_url: 1,
  youtube_url: 1,
  tiktok_url: 1,
  site_oficial_url: 1,

  // CONTEXTO E NARRATIVA (peso 0-1)
  biografia: 1,
  agendas_economicas: 2,
  posicoes_temas_chave: 2,
  ideologia_estimada: 1,

  // CAMPOS OBRIGATORIOS DE CONTEXTO E SISTEMA
  id_publico: 1,
  situacao_atual: 1,
  partido: 1,
  filiacao: 1,
  cargos_politicos: 2,
  historico: 2,
  base_eleitoral: 2,
  numero_candidatura: 3,
  id_tse: 3,
  situacao_eleitoral: 3,
  licitacoes: 4,
  processos: 5,
  historico_investigacoes: 5,
  movimentacoes_financeiras_suspeitas: 5,
  privilegios_regalias: 3,
  deteccao_proxy_empresa_fachada: 4,
  historico_trabalho: 2,
  presenca_plenario: 3,
  noticias_veiculos_confiaveis: 3,
  fontes_utilizadas: 1,
  data_atualizacao: 1,
  status_coleta_por_campo: 1,
  confianca_por_campo: 1,
};

export const REQUIRED_FIELD_GROUPS: Array<{
  group: string;
  priority: "critico_maximo" | "critico" | "medio" | "base";
  fields: string[];
}> = [
  {
    group: "dados_basicos",
    priority: "base",
    fields: ["nome_completo", "id_publico", "cargo_principal", "situacao_atual", "partido", "regiao"],
  },
  {
    group: "identificacao_politica",
    priority: "base",
    fields: ["filiacao", "cargos_politicos", "historico", "base_eleitoral"],
  },
  {
    group: "dados_eleitorais",
    priority: "critico",
    fields: ["desempenho_eleitoral", "numero_candidatura", "id_tse", "situacao_eleitoral", "patrimonio_tse"],
  },
  {
    group: "financeiro_relacoes",
    priority: "critico",
    fields: ["empresas_ligadas", "contratos_publicos", "licitacoes", "doacoes_recebidas", "uso_verba_publica"],
  },
  {
    group: "integridade_risco",
    priority: "critico_maximo",
    fields: [
      "processos",
      "historico_investigacoes",
      "movimentacoes_financeiras_suspeitas",
      "privilegios_regalias",
      "deteccao_proxy_empresa_fachada",
    ],
  },
  {
    group: "relacoes_contexto",
    priority: "medio",
    fields: ["familiares_ligados", "historico_trabalho"],
  },
  {
    group: "atividade_politica",
    priority: "medio",
    fields: ["votacoes_comportamento", "presenca_plenario", "agendas_economicas"],
  },
  {
    group: "fontes_externas",
    priority: "medio",
    fields: ["noticias_veiculos_confiaveis"],
  },
  {
    group: "metadados_sistema",
    priority: "base",
    fields: ["fontes_utilizadas", "data_atualizacao", "status_coleta_por_campo", "confianca_por_campo"],
  },
];

export const REQUIRED_PROFILE_FIELDS = Array.from(
  new Set(REQUIRED_FIELD_GROUPS.flatMap((group) => group.fields))
);

// ============================================================================
// CAMPOS CRÍTICOS - OBRIGATÓRIOS PARA LEITURA ROBUSTA
// ============================================================================

export const CRITICAL_FIELDS = [
  "patrimonio_tse", // Patrimônio confirmado TSE
  "processos_judiciais", // Processos judiciais
  "investigacoes_abertas", // Investigações
  "contratos_publicos", // Contratos públicos
  "uso_verba_publica", // Uso de verba pública
  "empresas_ligadas", // Empresas ligadas
  "doacoes_recebidas", // Doações recebidas
  "desempenho_eleitoral", // Desempenho eleitoral
  // aliases obrigatórios do contrato funcional
  "processos",
  "historico_investigacoes",
  "movimentacoes_financeiras_suspeitas",
  "privilegios_regalias",
  "deteccao_proxy_empresa_fachada",
  "licitacoes",
  "numero_candidatura",
  "id_tse",
  "situacao_eleitoral",
];

// ============================================================================
// CAMPOS DE INTEGRIDADE/RISCO
// ============================================================================

export const INTEGRITY_FIELDS = [
  "movimentacoes_suspeitas",
  "investigacoes_abertas",
  "processos_judiciais",
  "processos",
  "historico_investigacoes",
  "movimentacoes_financeiras_suspeitas",
  "empresas_ligadas",
  "contratos_publicos",
  "licitacoes_vencidas",
  "licitacoes",
  "uso_verba_publica",
  "privilegios_regalias",
  "deteccao_proxy_empresa_fachada",
  "privilégios_regalias",
  "doacoes_recebidas",
  "familiares_ligados",
  "noticias_negativas",
];

// ============================================================================
// PESOS DOS CAMPOS DE INTEGRIDADE (para cálculo de risco)
// ============================================================================

export const INTEGRITY_FIELD_WEIGHTS: Record<string, number> = {
  movimentacoes_financeiras_suspeitas: 5,
  historico_investigacoes: 5,
  processos: 5,
  empresas_ligadas: 4,
  contratos_publicos: 4,
  licitacoes: 4,
  uso_verba_publica: 5,
  privilegios_regalias: 3,
  doacoes_recebidas: 3,
  familiares_ligados: 2,
  noticias_veiculos_confiaveis: 3,
};

// ============================================================================
// ESCALA DE SUBSCORE PARA CADA CAMPO CRÍTICO DE INTEGRIDADE
// ============================================================================

/**
 * Para cada campo crítico de integridade, define um subscore:
 * - 85 = sem alerta
 * - 50 = informação insuficiente
 * - 40 = alerta leve documentado
 * - 25 = alerta moderado documentado
 * - 10 = alerta relevante e recorrente
 * - 0 = múltiplos alertas robustamente confirmados
 */
export const INTEGRITY_SUBSCORES = {
  sem_alerta: 85,
  informacao_insuficiente: 50,
  alerta_leve: 40,
  alerta_moderado: 25,
  alerta_relevante: 10,
  alertas_multiplos: 0,
};

// ============================================================================
// CONFIGURAÇÃO GLOBAL PADRÃO
// ============================================================================

export const DEFAULT_SCORE_CONFIG: ScoreConfiguration = {
  version: "v1.0.0",

  // Pesos do score final
  weights: {
    coverage_score: 0.3,
    source_quality_score: 0.25,
    evidence_score: 0.2,
    integrity_risk_score: 0.25,
  },

  // Pesos da confiança da nota
  score_confidence_weights: {
    coverage: 0.45,
    source_quality: 0.3,
    evidence: 0.25,
  },

  // Tetos por cobertura
  caps: {
    coverage_below_25_cap: 59,
    coverage_below_40_cap: 69,
    coverage_below_60_cap: 79,
  },

  // Penalidades
  penalties: {
    critical_missing_per_field: 3,
    partial_max_penalty: 20,
    partial_per_field: 0.8,
  },

  // Limiares de fonte fraca
  weak_source_thresholds: {
    moderate_penalty: 0.4, // 40% -> -10
    severe_penalty: 0.7, // 70% -> -18
  },

  // Campos customizados
  custom_field_weights: FIELD_WEIGHTS,
  critical_field_list: CRITICAL_FIELDS,
  integrity_field_list: INTEGRITY_FIELDS,
};

// ============================================================================
// HELPERS PARA ACESSO À CONFIGURAÇÃO
// ============================================================================

export function getFieldWeight(fieldKey: string, config?: ScoreConfiguration): number {
  const cfg = config || DEFAULT_SCORE_CONFIG;
  return (cfg.custom_field_weights?.[fieldKey] ?? 1) || 1;
}

export function isCriticalField(fieldKey: string, config?: ScoreConfiguration): boolean {
  const cfg = config || DEFAULT_SCORE_CONFIG;
  return cfg.critical_field_list?.includes(fieldKey) ?? false;
}

export function isIntegrityField(fieldKey: string, config?: ScoreConfiguration): boolean {
  const cfg = config || DEFAULT_SCORE_CONFIG;
  return cfg.integrity_field_list?.includes(fieldKey) ?? false;
}

export function getStatusCoverageMultiplier(status: FieldStatus): number {
  return STATUS_COVERAGE_MULTIPLIERS[status] ?? 0;
}

export function getStatusEvidenceMultiplier(status: FieldStatus): number {
  return STATUS_EVIDENCE_MULTIPLIERS[status] ?? 0;
}

export function getSourceTypeWeight(sourceType: string): number {
  return SOURCE_TYPE_WEIGHTS[sourceType as keyof typeof SOURCE_TYPE_WEIGHTS] ?? 0.1;
}

// ============================================================================
// DISCLAIMER OBRIGATÓRIO
// ============================================================================

export const SCORE_DISCLAIMER = `Esta nota é uma leitura técnica baseada em dados públicos, qualidade de fontes, confirmação cruzada e completude do perfil. Ela não substitui decisão judicial, não representa prova isolada de irregularidade e não pode ser interpretada como condenação, absolvição, culpa ou inocência. Perfis com baixa cobertura ou baixa confiança na nota devem ser lidos com cautela.`;

// ============================================================================
// MAPEAMENTO DE RÓTULOS
// ============================================================================

export const SCORE_BAND_LABELS = {
  baixa: "Baixa (0-39)",
  media: "Média (40-69)",
  alta: "Alta (70-100)",
};

export const CONFIDENCE_BANDS = {
  baixa: "Baixa",
  media: "Média",
  alta: "Alta",
};

export const SCORE_LABELS = {
  leitura_preliminar: "Leitura preliminar",
  parcialmente_confirmada: "Parcialmente confirmada",
  leitura_robusta: "Leitura robusta",
};
