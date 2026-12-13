import type { CoberturaBase } from "./estado-base";

export type { CoberturaBase, EstadoBase } from "./estado-base";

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
  /** Fonte oficial do cargo/período (Executivo, TSE, mesas das casas). */
  fonteNome?: string | null;
  fonteUrl?: string | null;
  coletadoEm?: string | null;
  eleicaoAno?: number | null;
  /** Limitação honesta, ex.: eleito sem exercício atual confirmado. */
  observacao?: string | null;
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
  /** Cargos em exercício confirmados por fonte oficial atual. */
  cargosAtuais?: string[];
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
  /**
   * exata/alias só com vínculo verificado. parcial = nome parecido
   * (confiança baixa, conferir); ambigua = vários candidatos, slug null;
   * nao_encontrada = sem registro correspondente.
   */
  metodo:
    | "exata"
    | "alias"
    | "parcial"
    | "ambigua"
    | "nao_encontrada"
    | "fonte_oficial"
    | "multifonte";
  slug: string | null;
  aviso?: string | null;
  candidatos?: Array<{
    slug: string;
    nome: string | null;
    cargo: string | null;
    confidence: number;
    metodo: "exata" | "alias" | "parcial";
  }>;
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

/** Um voto nominal importado da fonte oficial (como cada parlamentar votou). */
export interface LegislativeNominalVote {
  nome: string;
  partido: string | null;
  uf: string | null;
  /** Código normalizado: SIM, NAO, ABSTENCAO, OBSTRUCAO, AUSENTE, ... */
  escolhaCodigo: string;
  /** Rótulo em linguagem simples ("Sim", "Não", "Abstenção", ...). */
  escolha: string;
  /** Rótulo bruto exatamente como a fonte publicou. */
  rotuloFonte: string | null;
  /** Só quando a fonte declara; null = não informado (nunca inferido). */
  presenca: "presente" | "ausente" | null;
  politicoSlug: string | null;
}

export interface LegislativeNominalVoting {
  votacaoId: string;
  descricao: string | null;
  resultado: string | null;
  orgao: string | null;
  dataHora: string | null;
  fonteUrl: string | null;
  coletadoEm: string | null;
  placar: Record<string, number>;
  votos: LegislativeNominalVote[];
}

export interface LegislativeNominalVotesCoverage {
  /** ok = há votos importados; vazio = nada importado ainda; indisponivel = consulta falhou. */
  estado: "ok" | "vazio" | "indisponivel";
  totalVotacoes: number;
  totalVotos: number;
  periodoInicio: string | null;
  periodoFim: string | null;
  ultimaColeta: string | null;
  observacao: string;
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
  votacoesNominais?: LegislativeNominalVoting[];
  coberturaVotosNominais?: LegislativeNominalVotesCoverage;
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
  /** Cobertura dos votos nominais importados (não confundir com total de matérias). */
  coberturaVotosNominais?: LegislativeNominalVotesCoverage & {
    materiasComVotos: number;
    porCasa: Array<{ casa: LegislativeHouse; votacoes: number; votos: number; ultimaColeta: string | null }>;
  };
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
  /** false = fonte não acionada para este filtro (não conta como falha nem como zero). */
  acionada: boolean;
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
  /** Distingue base vazia/sem coleta de filtro sem resultado e de falha. */
  cobertura: CoberturaBase;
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
  /** Status processual por pessoa (citado ≠ investigado ≠ denunciado ≠ condenado). */
  statusProcessual?: ScandalPersonStatus;
  statusProcessualData?: string | null;
  /** Contraditório/resposta da defesa, quando registrado. */
  contraditorio?: string | null;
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
  /** true só para documento primário oficial; notícia é descoberta/repercussão. */
  documentoPrimario?: boolean;
  dataColeta?: string | null;
  /** Trecho/afirmação que o documento sustenta (nunca além dele). */
  sustenta?: string | null;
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

/**
 * GET /api/scandals — envelope com cobertura explícita. Antes era um array
 * puro: base vazia, filtro sem resultado e falha de coleta chegavam iguais
 * ([]) e a UI mostrava contadores zerados como se fossem dado.
 */
export interface ScandalsListResponse {
  items: ScandalCaseDetail[];
  cobertura: CoberturaBase;
}

/** GET /api/escandalos/monitoramento — idem: vazio ≠ indisponível. */
export interface ScandalMonitoringResponse<TItem = unknown> {
  items: TItem[];
  collectedAt: string | null;
  status: "ok" | "vazio" | "coletando" | "desatualizado" | "indisponivel";
  collecting: boolean;
  stale: boolean;
  source: string;
  disclaimer: string;
  cobertura: CoberturaBase;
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

/**
 * Modelo de dossiê curado de escândalo (docs/DOSSIES_BANCO_MASTER_INSS.md).
 *
 * Regras que o modelo impõe por construção:
 * - monitoramento NÃO é acusação; ninguém é acusado sem documento primário;
 * - citado / investigado / indiciado / denunciado / réu / condenado são
 *   estados distintos, sempre por pessoa e sempre com o documento que o
 *   sustenta (documentIds apontando para documento primário oficial);
 * - contraditório é obrigatório: resposta da defesa ou registro datado da
 *   tentativa de contato;
 * - sair de "monitoramento/em curadoria" para "dossiê confirmado" exige
 *   revisão dupla (quem monta não aprova).
 */
export type ScandalPersonStatus =
  | "citado"
  | "investigado"
  | "indiciado"
  | "denunciado"
  | "reu"
  | "condenado"
  | "absolvido"
  | "anulado"
  | "arquivado"
  | "nao_informado";

export type ScandalDossierReviewStatus =
  | "monitoramento"
  | "em_curadoria"
  | "aguardando_revisao_dupla"
  | "dossie_confirmado"
  | "historico_em_curadoria";

export interface ScandalPrimaryDocument {
  id: string;
  titulo: string;
  /** Órgão emissor (Banco Central, PF, MPF/PGR, STF, CGU, INSS, Congresso…). */
  orgao: string;
  tipo:
    | "ato_administrativo"
    | "nota_oficial"
    | "relatorio_auditoria"
    | "decisao_judicial"
    | "denuncia"
    | "relatorio_policial"
    | "acordo_homologado"
    | "documento_parlamentar"
    | "comunicado_mercado"
    | "outro_oficial";
  /** Data do fato/documento (ISO yyyy-mm-dd). Nunca a data de coleta. */
  data: string;
  url: string;
  /** Data em que a curadoria acessou a fonte (ISO yyyy-mm-dd). */
  dataColeta: string;
  /** O que este documento sustenta — e só isso. */
  sustenta: string;
  /** Limite honesto: o que o documento NÃO prova. */
  naoProva?: string;
  /** false = repercussão/defesa via imprensa; não sustenta vínculo sozinho. */
  primario: boolean;
}

export interface ScandalContradictory {
  /** Nome da pessoa/empresa à qual a resposta se refere. */
  referenteA: string;
  tipo: "resposta_defesa" | "nota_oficial_do_citado" | "tentativa_de_contato" | "sem_resposta_registrada";
  texto: string;
  data: string;
  fonteUrl?: string;
  /** true quando a fonte é imprensa reproduzindo a defesa (rotular). */
  viaImprensa?: boolean;
}

export interface ScandalCuratedPerson {
  nome: string;
  tipo: "pessoa" | "empresa" | "orgao";
  papelDocumentado: string;
  status: ScandalPersonStatus;
  /** Data do status (ISO), quando o documento a informa. */
  statusData?: string;
  /** IDs de ScandalPrimaryDocument que sustentam papel + status. */
  documentIds: string[];
  observacao?: string;
}

export interface ScandalCuratedTimelineEvent {
  data: string;
  titulo: string;
  descricao: string;
  /** Todo marco precisa de documento; sem documento, não entra na linha do tempo. */
  documentId: string;
}

export interface ScandalReviewChecklist {
  autor: string | null;
  autorData: string | null;
  /** Segundo revisor: obrigatoriamente diferente do autor. */
  revisor: string | null;
  revisorData: string | null;
  itens: {
    documentoPrimarioConferido: boolean;
    vinculoPessoaDocumentoConferido: boolean;
    statusPorPessoaConferido: boolean;
    contraditorioRegistrado: boolean;
    presuncaoInocenciaVisivel: boolean;
    rotulosSemAcusacaoIndevida: boolean;
  };
}

export interface CuratedScandalDossier {
  id: string;
  titulo: string;
  tema: string;
  reviewStatus: ScandalDossierReviewStatus;
  /** false enquanto não passar na revisão dupla — não publicar como dossiê. */
  publicavelComoDossie: boolean;
  presuncaoInocencia: string;
  resumoDocumentado: string;
  documentos: ScandalPrimaryDocument[];
  pessoas: ScandalCuratedPerson[];
  linhaDoTempo: ScandalCuratedTimelineEvent[];
  contraditorio: ScandalContradictory[];
  /** O que ainda falta para virar dossiê confirmado (gap explícito). */
  lacunas: string[];
  revisao: ScandalReviewChecklist;
  ultimaCuradoria: string;
}
