export interface DemoResponse {
  message: string;
}

export interface IndicatorSource {
  nome: string;
  link: string;
  calculo: string;
  tratamento: string;
}

export interface IndicatorAIAnalysis {
  resumo: string;
  positivo: string;
  negativo: string;
}

export interface EconomicIndicator {
  id: number;
  label: string;
  icone: string | null;
  atual: string | null;
  ano: string | null;
  cinco: string | null;
  variacao: string | null;
  grafico: number[];
  explicacao: string | null;
  impacto: string | null;
  previsao: string | null;
  previsaoDetalhada: string | null;
  alerta: string | null;
  detalhe: string | null;
  atualizadoEm: string | null;
  fonte: IndicatorSource | null;
  analiseIA: IndicatorAIAnalysis;
}

export interface PoliticianNewsItem {
  title: string;
  link: string;
  source: string;
  publishedAt: string | null;
}

export interface PoliticianSocialProfile {
  label: string;
  url: string;
}

export interface PoliticianSourceRegistryItem {
  chave: string;
  nome: string;
  url: string;
  tipo: "oficial" | "nao_oficial";
  categoria:
    | "federal"
    | "eleitoral_justica"
    | "legislativo"
    | "estadual_municipal"
    | "economico_societario"
    | "intermediaria";
  obrigatoria: boolean;
}

export interface PoliticianStructuredField {
  campo: string;
  valor: string | number | boolean | null;
  label: string;
  fonteNome: string;
  fonteUrl: string | null;
  fonteTipo: "oficial" | "nao_oficial";
  statusVerificacao: "confirmado" | "parcial" | "nao_verificado";
  coletadoEm: string;
}

export interface PoliticianFieldAttempt {
  campo: string;
  consulta: string;
  fonteNome: string;
  fonteUrl: string | null;
  metodo:
    | "banco_local"
    | "alias"
    | "fuzzy"
    | "fonte_oficial"
    | "fonte_estruturada"
    | "busca_web"
    | "busca_dominio"
    | "scraping"
    | "extracao_semantica"
    | "multifonte";
  resultado: "preenchido" | "vazio" | "rejeitado" | "erro";
  detalhe: string;
  confidence: number;
  coletadoEm: string;
}

export interface PoliticianDossierMeta {
  fontesObrigatorias: PoliticianSourceRegistryItem[];
  camposObrigatorios: string[];
  camposPreenchidos: number;
  camposFaltantes: number;
  completudePercentual: number;
  observacaoColeta: string;
  tentativasPorCampo?: Record<string, PoliticianFieldAttempt[]>;
}

export interface PoliticianMandate {
  titulo: string;
  casa: string;
  estado: string | null;
  inicio: string | null;
  fim: string | null;
  status: string;
}

export interface PoliticianSection {
  status: "available" | "partial" | "unavailable";
  resumo: string;
  itens: Array<
    | string
    | {
        label: string;
        value?: string | null;
        descricao?: string | null;
        url?: string | null;
        origemDados?: string | null;
        confiabilidade?: "alta" | "media" | "baixa";
      }
  >;
}

export interface PoliticianRiskAnalysis {
  score: number;
  nivel: string;
  explicacao: string;
}

export interface PoliticianIdeology {
  classificacao: string;
  baseadoEmPartido: string;
  baseadoEmVotacoes: string;
  baseadoEmDiscursos: string;
}

export interface PoliticianProfileDetail {
  ai_connections_report?: string | null;
  idade: number | null;
  dataNascimento: string | null;
  estadoNascimento: string | null;
  naturalidade: string | null;
  cpf: string | null;
  identificadoresPublicos: {
    idNoTse: string | null;
    numeroCandidatura: string | null;
    situacaoEleitoral: string | null;
    referenciasSituacao: string[];
    idPublico: string | null;
  };
  mandatos: PoliticianMandate[];
  carreiraPolitica: string;
  sumarioIA: string;
  patrimonioDeclarado: PoliticianSection;
  historico: PoliticianSection;
  empresasLigadas: PoliticianSection;
  doacoesRecebidas: PoliticianSection;
  familiaresLigados: PoliticianSection;
  contratosPublicos: PoliticianSection;
  licitacoes: PoliticianSection;
  movimentacoesSuspeitas: PoliticianSection;
  votacoesEComportamento: PoliticianSection;
  historicoProcessosEInvestigacoes: PoliticianSection;
  processos: PoliticianSection;
  usoDeVerbaPublica: PoliticianSection;
  privilegiosERegalias: PoliticianSection;
  presencaPlenario: PoliticianSection;
  deteccaoProxyEmpresaFachada: PoliticianSection;
  analiseNoticiasEscandalos: PoliticianSection;
  scoreDeRisco: PoliticianRiskAnalysis;
  ideologiaEstimada: PoliticianIdeology;
  cargosPoliticos: PoliticianSection;
  historicoDeTrabalho: PoliticianSection;
  filiacao: PoliticianSection;
  estado: string | null;
  regiao: string | null;
  baseEleitoral: string;
  desempenhoEleitoral: PoliticianSection;
  agendasEconomicas: PoliticianSection;
  redesSociais: PoliticianSocialProfile[];
  ultimasNoticias: PoliticianNewsItem[];
  dossieMeta?: PoliticianDossierMeta;
  camposEstruturados?: PoliticianStructuredField[];
}

export interface PoliticianListItem {
  id: number;
  slug: string;
  nome: string;
  cargo: string;
  partido: string | null;
  partidoNome: string | null;
  estado: string | null;
  regiao: string | null;
  casa: string;
  fotoUrl: string | null;
  updatedAt: string;
  statusAtual: string | null;
  scoreRisco: number;
  nivelRisco: string;
  ideologiaEstimada: string;
  resumo: string;
}

export interface PoliticianListMeta {
  page: number;
  pageSize: number;
  total: number;
  totalPages: number;
}

export interface PoliticianDetailResponse extends PoliticianListItem {
  nomeCompleto: string | null;
  email: string | null;
  site: string | null;
  fonteUrl: string | null;
  atualizadoEm: string;
  detalhe: PoliticianProfileDetail;
}

export type PoliticianProfileStatus = "pending" | "partial" | "ready_core" | "ready_full" | "failed";

export interface PoliticianProfileInitialResponse {
  slug: string;
  nome: string;
  nomeCompleto: string | null;
  cargo: string;
  partido: string | null;
  partidoNome: string | null;
  estado: string | null;
  regiao: string | null;
  casa: string;
  fotoUrl: string | null;
  updatedAt: string;
  statusAtual: string | null;
  scoreRisco: number;
  nivelRisco: string;
  ideologiaEstimada: string;
  resumo: string;
  profileStatus: PoliticianProfileStatus;
  completenessPercent: number;
  fontes: Array<{
    nome: string;
    url: string | null;
    tipo: "oficial" | "nao_oficial";
  }>;
  alertas: string[];
}

export interface PoliticianProfileSectionsResponse {
  slug: string;
  updatedAt: string;
  profileStatus: PoliticianProfileStatus;
  completenessPercent: number;
  sections: {
    mandatos: PoliticianMandate[];
    patrimonioDeclarado: PoliticianSection;
    historico: PoliticianSection;
    cargosPoliticos: PoliticianSection;
    filiacao: PoliticianSection;
    presencaPlenario: PoliticianSection;
    desempenhoEleitoral: PoliticianSection;
    empresasLigadas: PoliticianSection;
    doacoesRecebidas: PoliticianSection;
    familiaresLigados: PoliticianSection;
    contratosPublicos: PoliticianSection;
    licitacoes: PoliticianSection;
    historicoDeTrabalho: PoliticianSection;
    movimentacoesSuspeitas: PoliticianSection;
    votacoesEComportamento: PoliticianSection;
    historicoProcessosEInvestigacoes: PoliticianSection;
    processos: PoliticianSection;
    usoDeVerbaPublica: PoliticianSection;
    privilegiosERegalias: PoliticianSection;
    deteccaoProxyEmpresaFachada: PoliticianSection;
    analiseNoticiasEscandalos: PoliticianSection;
    ultimasNoticias: PoliticianNewsItem[];
    redesSociais: PoliticianSocialProfile[];
  };
}

export interface PoliticianEntityResolutionResponse {
  query_original: string;
  nome_encontrado: string | null;
  aliases: string[];
  cargo: string | null;
  fonte_principal: string | null;
  fontes_secundarias: string[];
  confidence: number;
  metodo: "exata" | "alias" | "fonte_oficial" | "multifonte";
  slug: string | null;
}

export interface ElectedOfficeCoverageItem {
  officeCode: string;
  officeTitle: string;
  officeScope: string;
  officeLevel: string;
  targetTotal: number;
  coveredTotal: number;
  missingTotal: number;
  status: string;
  sourceSummary: string;
  notes: string | null;
  updatedAt: string;
}

export interface ElectedOfficeCoverageResponse {
  overview: {
    targetPositions: number;
    coveredPositions: number;
    missingPositions: number;
    coveredOfficeTypes: number;
    totalOfficeTypes: number;
  };
  offices: ElectedOfficeCoverageItem[];
}

export interface CurrentElectedOfficeItem {
  officeCode: string;
  officeTitle: string;
  officeScope: string;
  officeLevel: string;
  jurisdictionCode: string | null;
  jurisdictionName: string | null;
  state: string | null;
  electionYear: number | null;
  electionStatus: string;
  slug: string;
  nome: string;
  nomeCompleto: string | null;
  partido: string | null;
  partidoNome: string | null;
  casaOrigem: string;
  fotoUrl: string | null;
  statusAtual: string | null;
}

export type LegislativeHouse = "camara" | "senado";
export type LegislativeDataOrigin = "source" | "cache";
export type LegislativeConfidence = "alto" | "medio" | "baixo";
export type LegislativeCompleteness = "completo" | "parcial" | "minimo";

export interface LegislativeSourceReference {
  nome: string;
  casa: LegislativeHouse;
  endpoint: string;
  url: string;
  tipo: "api_oficial" | "servico_oficial";
  coletadoEm: string;
  atualizadoEm: string | null;
  origem: LegislativeDataOrigin;
  idadeCacheSegundos: number;
}

export interface LegislativeFieldConfidence {
  campo: string;
  nivel: LegislativeConfidence;
  motivo: string;
}

export interface LegislativePersonReference {
  nome: string;
  papel: string;
  partido: string | null;
  uf: string | null;
}

export interface LegislativeEvent {
  id: string;
  tipo: string;
  descricao: string;
  dataHora: string | null;
  orgao: string | null;
  url: string | null;
}

export interface LegislativeVoteSummary {
  resultado: string | null;
  resumo: string | null;
  placar: {
    sim: number | null;
    nao: number | null;
    abstencao: number | null;
    outros: number | null;
    total: number | null;
  } | null;
}

export interface LegislativeMatterListItem {
  id: string;
  fonte: LegislativeSourceReference;
  idOriginal: string;
  casa: LegislativeHouse;
  tipoMateria: string | null;
  sigla: string | null;
  numero: string | null;
  ano: string | null;
  codigoExibivel: string;
  ementaOficial: string | null;
  resumoFiel: string | null;
  assuntoPrincipal: string | null;
  subassuntos: string[];
  autores: LegislativePersonReference[];
  relator: LegislativePersonReference | null;
  partido: string | null;
  uf: string | null;
  orgaoAtual: string | null;
  situacaoAtual: string | null;
  etapaTramitacao: string | null;
  dataApresentacao: string | null;
  dataUltimaMovimentacao: string | null;
  dataPrevistaAgenda: string | null;
  resultadoVotacao: string | null;
  votacao: LegislativeVoteSummary | null;
  eventosRelevantes: LegislativeEvent[];
  linksOficiais: Array<{ label: string; url: string }>;
  coletadoEm: string;
  atualizadoEm: string | null;
  completude: LegislativeCompleteness;
  camposAusentes: string[];
  confiancaCampos: LegislativeFieldConfidence[];
}

export interface LegislativeMatterDetail extends LegislativeMatterListItem {
  cronologia: LegislativeEvent[];
  agendaRelacionada: LegislativeAgendaItem[];
  transparencia: {
    fontePrincipal: LegislativeSourceReference;
    fontesRelacionadas: LegislativeSourceReference[];
    camposAusentes: string[];
    observacoes: string[];
  };
}

export interface LegislativeAgendaItem {
  id: string;
  casa: LegislativeHouse;
  tipo: string;
  descricao: string;
  orgao: string | null;
  dataHoraInicio: string | null;
  dataHoraFim: string | null;
  situacao: string | null;
  materiasRelacionadas: Array<{
    id: string | null;
    codigoExibivel: string;
    descricao: string | null;
  }>;
  fonte: LegislativeSourceReference;
  linksOficiais: Array<{ label: string; url: string }>;
}

export interface LegislativeSyncStatus {
  fontesAtivas: Array<{
    casa: LegislativeHouse;
    nome: string;
    ativo: boolean;
    detalhe: string;
    ultimaColeta: string | null;
  }>;
  ultimaAtualizacao: string | null;
  status: "ok" | "parcial" | "erro";
}

export interface LegislativeAggregates {
  totalRegistros: number;
  emTramitacao: number;
  pautadas: number;
  comVotacao: number;
  atualizadasRecentemente: number;
  distribuicaoPorCasa: Array<{ label: string; total: number }>;
  distribuicaoPorTipo: Array<{ label: string; total: number }>;
  distribuicaoPorStatus: Array<{ label: string; total: number }>;
  ultimasAtualizacoes: LegislativeMatterListItem[];
}

export interface LegislativeListResponse {
  items: LegislativeMatterListItem[];
  page: number;
  pageSize: number;
  total: number;
  totalPages: number;
  aggregates: LegislativeAggregates;
  syncStatus: LegislativeSyncStatus;
}

export interface LegislativeAgendaResponse {
  items: LegislativeAgendaItem[];
  syncStatus: LegislativeSyncStatus;
}

export type ExploreResultType =
  | "politician"
  | "matter"
  | "voting"
  | "region"
  | "party"
  | "committee";

export interface ExploreSourceMeta {
  nome: string;
  url: string | null;
  tipo: "api_oficial" | "servico_oficial" | "derivado_oficial";
  origem: LegislativeDataOrigin;
  coletadoEm: string;
  atualizadoEm: string | null;
  idadeCacheSegundos: number;
  observacao: string | null;
}

export interface ExploreResultTag {
  label: string;
  tone?: "default" | "muted" | "positive" | "warning";
}

export interface ExploreResult {
  id: string;
  tipo: ExploreResultType;
  titulo: string;
  subtitulo: string | null;
  descricao: string | null;
  href: string;
  fonte: ExploreSourceMeta;
  atualizadoEm: string | null;
  completude: "completo" | "parcial" | "minimo";
  camposAusentes: string[];
  tags: ExploreResultTag[];
  metadata: Array<{ label: string; value: string }>;
}

export interface ExploreGroup {
  tipo: ExploreResultType;
  titulo: string;
  total: number;
  items: ExploreResult[];
}

export interface ExploreSuggestion {
  id: string;
  label: string;
  tipo: ExploreResultType;
  subtitulo: string | null;
  href: string | null;
  fonte: ExploreSourceMeta;
}

export interface ExploreHighlightSection {
  id: string;
  titulo: string;
  descricao: string;
  items: ExploreResult[];
}

export interface ExploreCategoryShortcut {
  id: string;
  label: string;
  description: string;
  href: string;
  count: number | null;
}

export interface ExploreFilterState {
  query: string;
  entity: ExploreResultType | "all";
  house: "" | LegislativeHouse;
  party: string;
  state: string;
  region: string;
  status: string;
  topic: string;
  organ: string;
  matterType: string;
  sort: "relevance" | "updated" | "activity";
  page: number;
  pageSize: number;
}

export interface ExploreFacets {
  parties: string[];
  states: string[];
  houses: Array<{ value: LegislativeHouse; label: string }>;
  resultTypes: Array<{ value: ExploreResultType; label: string }>;
  topics: string[];
  organs: string[];
}

export interface ExploreSyncSource {
  id: string;
  label: string;
  active: boolean;
  detail: string;
  updatedAt: string | null;
}

export interface ExploreResponse {
  query: string;
  page: number;
  pageSize: number;
  total: number;
  totalPages: number;
  groups: ExploreGroup[];
  highlights: ExploreHighlightSection[];
  shortcuts: ExploreCategoryShortcut[];
  facets: ExploreFacets;
  sync: {
    status: "ok" | "partial" | "error";
    updatedAt: string | null;
    sources: ExploreSyncSource[];
  };
}

export type ScandalStatus =
  | "investigacao"
  | "denunciado"
  | "julgamento"
  | "condenado"
  | "anulado"
  | "arquivado"
  | "encerrado";

export type ScandalEntityType =
  | "pessoa"
  | "empresa"
  | "orgao"
  | "operador"
  | "familiar"
  | "intermediario"
  | "testemunha"
  | "conta"
  | "contrato"
  | "imovel";

export type ScandalEventType =
  | "decisao"
  | "denuncia"
  | "prisao"
  | "busca"
  | "delacao"
  | "recurso"
  | "votacao"
  | "relatorio"
  | "bloqueio"
  | "soltura"
  | "anulacao"
  | "condenacao"
  | "audiencia"
  | "documento"
  | "outro";

export interface ScandalTimelineEvent {
  data: string;
  tipo: ScandalEventType;
  titulo: string;
  descricao: string;
  envolvidosRelacionados?: string[];
  documentoAssociado?: string | null;
  orgaoRelacionado?: string | null;
  impacto?: string | null;
  iaExplica: string;
}

export interface ScandalEntity {
  id: string;
  nome: string;
  aliases: string[];
  tipo: ScandalEntityType;
  subtipo?: string | null;
  cargo?: string | null;
  organizacao?: string | null;
  papel: string;
  statusJuridico: string;
  grauCentralidade: number;
  relacoesPrincipais: string[];
  documentosCitados: string[];
  eventosRelacionados: string[];
  fontes: string[];
  miniBio?: string | null;
  fatosConfirmados?: string[];
  pontosEmDisputa?: string[];
  observacaoJuridica?: string | null;
}

export interface ScandalDocument {
  id: string;
  titulo: string;
  tipo: string;
  subtipo?: string | null;
  numeroProcesso?: string | null;
  data: string;
  orgaoFonte: string;
  resumoIA: string;
  trechosChave: string[];
  envolvidosCitados: string[];
  grauRelevancia: "alta" | "media" | "baixa";
  linkOrigem?: string | null;
  confiabilidade: "alta" | "media" | "baixa";
  textoOriginal?: string | null;
  textoExplicado?: string | null;
  versaoOriginal?: string | null;
  versaoExplicada?: string | null;
}

export interface ScandalMoneyFlowStep {
  id: string;
  origem: string;
  intermediario?: string | null;
  destino: string;
  valor?: string | null;
  data?: string | null;
  tipo: string;
  observacoes?: string | null;
  ativoAdquirido?: string | null;
}

export interface ScandalEvidenceItem {
  frase: string;
  nivelEvidencia: "confirmado" | "investigado" | "citado" | "contestado";
  fonte: string;
  data: string;
  observacaoLegal: string;
  categoria: "fato_confirmado" | "investigacao" | "disputa" | "narrativa";
}

export interface ScandalPublicContextItem {
  tipo: "nota_oficial" | "imprensa" | "manifestacao" | "fala_publica" | "repercussao";
  fonte: string;
  data: string;
  texto: string;
}

export interface ScandalLiveUpdate {
  tipo: "decisao" | "documento" | "ator" | "status" | "conexao" | "correcao" | "editorial";
  data: string;
  texto: string;
}

export interface ScandalGraphNode {
  id: string;
  label: string;
  kind: "case" | ScandalEntityType | "evento" | "conta" | "contrato" | "imovel";
  group: string;
  size: number;
  status?: string | null;
}

export interface ScandalGraphLink {
  source: string;
  target: string;
  relation: string;
  label: string;
  kind: "financa" | "institucional" | "factual" | "temporal" | "juridico";
  confirmacao: "confirmado" | "investigado" | "citado" | "contestado";
  temporalidade?: string | null;
}

export interface ScandalOverviewBlock {
  title: string;
  value: string;
  description: string;
}

export interface ScandalSectionsResponse {
  overview: {
    status: ScandalStatus;
    quickSummary: string;
    blocks: ScandalOverviewBlock[];
    principalActors: string[];
    criticalPoints: string[];
    legalAlerts: string[];
  };
  timeline: {
    items: ScandalTimelineEvent[];
    filters: string[];
  };
  entities: {
    items: ScandalEntity[];
    visibleCount: number;
    totalCount: number;
  };
  graph: {
    nodes: ScandalGraphNode[];
    links: ScandalGraphLink[];
  };
  documents: {
    items: ScandalDocument[];
    documentTypes: string[];
  };
  moneyFlow: {
    items: ScandalMoneyFlowStep[];
    mapLegend: string[];
  };
  evidence: {
    confirmed: ScandalEvidenceItem[];
    disputed: ScandalEvidenceItem[];
    narratives: ScandalEvidenceItem[];
  };
  ai: {
    summary: string;
    prompts: string[];
    compareHints: string[];
  };
  publicContext: {
    items: ScandalPublicContextItem[];
  };
  updates: {
    items: ScandalLiveUpdate[];
  };
}

export interface ScandalCaseSummary {
  id: string;
  titulo: string;
  subtitulo: string;
  status: ScandalStatus;
  ultimaAtualizacao: string;
  valorEnvolvido: string;
  orgaosEnvolvidos: string[];
  resumo30s: string;
  apelidoOperacao?: string | null;
  cidade?: string | null;
  estado?: string | null;
  tipoFraude?: string | null;
  faseProcessual?: string | null;
}

export interface ScandalCaseDetail extends ScandalCaseSummary {
  explicacaoSimples: string;
  explicacaoDetalhada: string;
  explicacaoTecnica: string;
  fatosConfirmados: string[];
  emInvestigacao: string[];
  narrativasPoliticas: string[];
  timeline: ScandalTimelineEvent[];
  envolvidos: ScandalEntity[];
  votos: Array<{
    nome: string;
    partido: string;
    uf: string;
    voto: "sim" | "nao" | "abstencao" | "ausente";
    descricaoVoto?: string;
  }>;
  documentos: ScandalDocument[];
  glossario: Record<string, string>;
  mudancasHoje: string[];
  processos?: string[];
  fluxoFinanceiro?: ScandalMoneyFlowStep[];
  reacoesPublicas?: ScandalPublicContextItem[];
}

export interface ExploreSuggestionsResponse {
  query: string;
  suggestions: ExploreSuggestion[];
  sync: {
    status: "ok" | "partial" | "error";
    updatedAt: string | null;
    sources: ExploreSyncSource[];
  };
}
