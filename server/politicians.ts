import AdmZip from "adm-zip";
import axios from "axios";
import { createHash } from "node:crypto";
import fs from "node:fs";
import os from "node:os";
import path from "node:path";
import {
  PoliticianDetailResponse,
  PoliticianDossierMeta,
  PoliticianEntityResolutionResponse,
  PoliticianFieldAttempt,
  PoliticianListItem,
  PoliticianMandate,
  PoliticianNewsItem,
  PoliticianProfileDetail,
  PoliticianSection,
  PoliticianSocialProfile,
  PoliticianSourceRegistryItem,
  PoliticianStructuredField,
} from "@shared/api";
import { openDb } from "./db";

const CAMARA_API = "https://dadosabertos.camara.leg.br/api/v2";
const SENADO_API = "https://legis.senado.leg.br/dadosabertos";
const PUBLIC_DATA_USER_AGENT = "TransBrasil/1.0 (contato: dados-publicos)";
const CAMARA_SALARY_URL =
  "https://www2.camara.leg.br/comunicacao/assessoria-de-imprensa/guia-para-jornalistas/salario-de-deputados";
const SENADO_SALARY_URL =
  "https://www12.senado.leg.br/perguntas-frequentes/canais-de-atendimento/gestao-de-pessoas/quanto-ganha-um-senador";
const POLITICIANS_REFRESH_MS = 12 * 60 * 60 * 1000;
const POLITICIAN_LIST_CACHE_MS = 60 * 1000;
const POLITICIAN_FACETS_CACHE_MS = 10 * 60 * 1000;
const POLITICIAN_LIST_TOTAL_CACHE_MS = 60 * 1000;
const POLITICIAN_LIST_CACHE_MAX_ENTRIES = 50;
const TSE_CACHE_DIR = path.join(os.tmpdir(), "transbrasil-tse-cache");
const TSE_CACHE_MAX_AGE_MS = 24 * 60 * 60 * 1000;
const TSE_CANDIDATE_YEARS = [2024, 2022, 2020, 2018];
const TSE_DATASETS = {
  candidatos: (year: number) =>
    `https://cdn.tse.jus.br/estatistica/sead/odsele/consulta_cand/consulta_cand_${year}.zip`,
  bens: (year: number) =>
    `https://cdn.tse.jus.br/estatistica/sead/odsele/bem_candidato/bem_candidato_${year}.zip`,
  prestacaoContas: (year: number) =>
    `https://cdn.tse.jus.br/estatistica/sead/odsele/prestacao_contas/prestacao_de_contas_eleitorais_candidatos_${year}.zip`,
};
const BELSAVE_RANKINGS_SEED_PATH = path.join(
  process.cwd(),
  "server",
  "data",
  "belsave_rankings_seed_2026.json",
);
const NOTABLE_PUBLIC_FIGURES_SEED_PATH = path.join(
  process.cwd(),
  "server",
  "data",
  "notable_public_figures_seed.json",
);

const REQUIRED_DOSSIER_FIELDS = [
  "id_publico",
  "slug",
  "nome_exibicao",
  "nome_completo",
  "foto_url",
  "cargo_principal",
  "partido_sigla",
  "partido_nome",
  "estado_sigla",
  "municipio",
  "regiao",
  "fonte_principal",
  "status_dossie",
  "tse_id",
  "ano_eleicao_referencia",
  "numero_candidatura",
  "cpf_mascarado",
  "id_camara",
  "id_senado",
  "id_wikidata",
  "id_receita_cnpj_relacionado",
  "data_nascimento",
  "idade",
  "sexo_genero",
  "nome_urna",
  "naturalidade_municipio",
  "naturalidade_estado",
  "nacionalidade",
  "estado_civil",
  "grau_instrucao",
  "ocupacao",
  "cor_raca_quando_publica",
  "biografia_resumo",
  "ideologia_estimada",
  "ideologia_metodologia",
  "base_eleitoral_resumo",
  "carreira_politica_resumo",
  "status_em_exercicio",
  "casa_legislativa_atual",
  "gabinete_atual",
  "cargo_em_exercicio",
  "primeiro_mandato_ano",
  "eleicao_ano",
  "eleicao_turno",
  "uf_eleicao",
  "municipio_eleicao",
  "cargo_disputado",
  "partido_na_eleicao",
  "federacao_coligacao",
  "numero_urna",
  "situacao_candidatura",
  "situacao_turno",
  "resultado_eleitoral",
  "eleito",
  "suplente",
  "total_votos",
  "percentual_votos",
  "fonte_tse_url",
  "mandato_id",
  "cargo_mandato",
  "casa_legislativa",
  "uf_mandato",
  "municipio_mandato",
  "data_inicio",
  "data_fim",
  "status_mandato",
  "forma_ingresso",
  "motivo_saida",
  "titular_ou_suplente",
  "observacoes_mandato",
  "patrimonio_total_declarado",
  "patrimonio_moeda",
  "patrimonio_ano_referencia",
  "quantidade_bens",
  "variacao_patrimonial_percentual",
  "variacao_patrimonial_absoluta",
  "patrimonio_status_coleta",
  "patrimonio_observacoes",
  "bem_id",
  "descricao_bem",
  "tipo_bem",
  "valor_bem",
  "percentual_participacao",
  "localizacao_bem",
  "fonte_bem",
  "ano_referencia_bem",
  "receita_total",
  "despesa_total",
  "saldo_final",
  "limite_gastos",
  "sobras_campanha",
  "dividas_campanha",
  "financiamento_coletivo",
  "quantidade_doadores",
  "quantidade_fornecedores",
  "status_prestacao_contas",
  "parecer_contas",
  "transacao_id",
  "tipo_transacao",
  "nome_origem_destino",
  "cpf_cnpj_mascarado",
  "valor",
  "data",
  "descricao",
  "categoria",
  "fonte",
  "filiacao_atual_sigla",
  "filiacao_atual_nome",
  "data_filiacao_atual",
  "historico_filiacoes",
  "mudancas_partidarias",
  "cargo_partidario",
  "lideranca_partidaria",
  "projetos_apresentados",
  "projetos_relatoria",
  "votacoes_participadas",
  "presenca_plenario_percentual",
  "faltas_justificadas",
  "faltas_nao_justificadas",
  "discursos_quantidade",
  "temas_prioritarios",
  "alinhamento_governo",
  "alinhamento_partido",
  "score_confiabilidade",
  "nivel_confiabilidade",
  "justificativa_score",
  "alertas_publicos_count",
  "lacunas_relevantes_count",
  "processos_count",
  "investigacoes_count",
  "movimentacoes_suspeitas_flag",
  "empresas_fachada_flag",
  "uso_sensivel_verba_publica_flag",
  "risco_resumo",
  "disclaimer_legal",
  "evento_integridade_id",
  "tipo_evento",
  "subtipo_evento",
  "orgao_origem",
  "numero_processo",
  "tribunal_ou_orgao",
  "data_abertura",
  "data_atualizacao",
  "status_atual",
  "resultado",
  "assunto",
  "gravidade_estimada",
  "link_oficial",
  "resumo_factual",
  "fonte_oficial",
  "noticia_id",
  "titulo",
  "veiculo",
  "url",
  "data_publicacao",
  "tipo_fonte",
  "confiabilidade_fonte",
  "resumo_editorial",
  "tema",
  "sentimento_editorial_neutro_positivo_negativo",
  "instagram_url",
  "facebook_url",
  "x_twitter_url",
  "youtube_url",
  "tiktok_url",
  "site_oficial_url",
  "whatsapp_canal_url",
  "outras_redes_json",
  "redes_verificadas",
  "proposta_governo_url",
  "propostas_resumo",
  "agendas_economicas_resumo",
  "posicoes_temas_chave",
  "promessas_campanha_json",
  "tag_temas",
  "status_disponibilidade",
  "status_verificacao",
  "fonte_nome",
  "fonte_url",
  "fonte_tipo",
  "coletado_em",
  "atualizado_em",
  "hash_registro",
  "versao_schema",
  "observacao_coleta",
  "tem_dado_suficiente",
  "tem_alerta_importante",
  "tem_processo_relevante",
  "tem_patrimonio",
  "tem_rede_social",
  "tem_mandato_ativo",
  "tem_foto",
  "completude_percentual",
] as const;

const COMMON_DOSSIER_FIELDS = [
  "id_publico",
  "slug",
  "nome_exibicao",
  "nome_completo",
  "foto_url",
  "cargo_principal",
  "partido_sigla",
  "partido_nome",
  "estado_sigla",
  "regiao",
  "fonte_principal",
  "status_dossie",
  "data_nascimento",
  "idade",
  "naturalidade_municipio",
  "naturalidade_estado",
  "biografia_resumo",
  "ideologia_estimada",
  "ideologia_metodologia",
  "base_eleitoral_resumo",
  "carreira_politica_resumo",
  "score_confiabilidade",
  "nivel_confiabilidade",
  "justificativa_score",
  "alertas_publicos_count",
  "lacunas_relevantes_count",
  "risco_resumo",
  "disclaimer_legal",
  "site_oficial_url",
  "instagram_url",
  "facebook_url",
  "x_twitter_url",
  "youtube_url",
  "status_disponibilidade",
  "status_verificacao",
  "fonte_nome",
  "fonte_url",
  "fonte_tipo",
  "coletado_em",
  "atualizado_em",
  "tem_rede_social",
  "tem_foto",
] as const;

const LEGISLATIVE_DOSSIER_FIELDS = [
  "status_em_exercicio",
  "casa_legislativa_atual",
  "gabinete_atual",
  "cargo_em_exercicio",
  "primeiro_mandato_ano",
  "mandato_id",
  "cargo_mandato",
  "casa_legislativa",
  "uf_mandato",
  "municipio_mandato",
  "data_inicio",
  "data_fim",
  "status_mandato",
  "titular_ou_suplente",
  "projetos_apresentados",
  "projetos_relatoria",
  "votacoes_participadas",
  "presenca_plenario_percentual",
  "discursos_quantidade",
  "historico_filiacoes",
] as const;

const ELECTORAL_DOSSIER_FIELDS = [
  "tse_id",
  "ano_eleicao_referencia",
  "numero_candidatura",
  "nome_urna",
  "eleicao_ano",
  "eleicao_turno",
  "uf_eleicao",
  "municipio_eleicao",
  "cargo_disputado",
  "partido_na_eleicao",
  "federacao_coligacao",
  "numero_urna",
  "situacao_candidatura",
  "situacao_turno",
  "resultado_eleitoral",
  "eleito",
  "suplente",
  "total_votos",
  "percentual_votos",
  "fonte_tse_url",
  "patrimonio_total_declarado",
  "patrimonio_ano_referencia",
  "quantidade_bens",
  "receita_total",
  "despesa_total",
  "status_prestacao_contas",
] as const;

const EXECUTIVE_DOSSIER_FIELDS = [
  "status_em_exercicio",
  "cargo_em_exercicio",
  "historico_filiacoes",
  "redes_verificadas",
  "propostas_resumo",
  "agendas_economicas_resumo",
  "posicoes_temas_chave",
  "tem_mandato_ativo",
] as const;

const REQUIRED_SOURCE_CATALOG: PoliticianSourceRegistryItem[] = [
  { chave: "portal_transparencia_cgu", nome: "Portal da Transparência do Governo Federal", url: "https://portaldatransparencia.gov.br/", tipo: "oficial", categoria: "federal", obrigatoria: true },
  { chave: "api_portal_transparencia_cgu", nome: "API do Portal da Transparência", url: "https://portaldatransparencia.gov.br/api-de-dados", tipo: "oficial", categoria: "federal", obrigatoria: true },
  { chave: "rede_transparencia", nome: "Rede de Transparência", url: "https://www.gov.br/acessoainformacao/pt-br/rede-transparencia", tipo: "oficial", categoria: "federal", obrigatoria: true },
  { chave: "catalogo_nacional_dados", nome: "Catálogo Nacional de Dados", url: "https://www.gov.br/economia/pt-br/acesso-a-informacao/dados-abertos/catalogo-nacional-de-dados", tipo: "oficial", categoria: "federal", obrigatoria: true },
  { chave: "dados_gov_br", nome: "Portal de Dados Abertos", url: "https://dados.gov.br/", tipo: "oficial", categoria: "federal", obrigatoria: true },
  { chave: "catalogo_bases_federais", nome: "Catálogo de Bases de Dados da Administração Federal", url: "https://www.gov.br/economia/pt-br/acesso-a-informacao/dados-abertos", tipo: "oficial", categoria: "federal", obrigatoria: true },
  { chave: "cgu_dados_abertos", nome: "CGU Dados Abertos", url: "https://www.gov.br/cgu/pt-br/acesso-a-informacao/dados-abertos", tipo: "oficial", categoria: "federal", obrigatoria: true },
  { chave: "cgu_pad", nome: "CGU Processos Administrativos Disciplinares", url: "https://dados.gov.br/dados/conjuntos-dados/processos-administrativos-disciplinares-pad", tipo: "oficial", categoria: "federal", obrigatoria: true },
  { chave: "ceis", nome: "CEIS", url: "https://portaldatransparencia.gov.br/sancoes/consulta?ordenarPor=nome&direcao=asc", tipo: "oficial", categoria: "federal", obrigatoria: true },
  { chave: "cnep", nome: "CNEP", url: "https://portaldatransparencia.gov.br/sancoes/consulta?cadastro=2", tipo: "oficial", categoria: "federal", obrigatoria: true },
  { chave: "cepim", nome: "CEPIM/CEP", url: "https://portaldatransparencia.gov.br/cepim", tipo: "oficial", categoria: "federal", obrigatoria: true },
  { chave: "falabr", nome: "Fala.BR", url: "https://falabr.cgu.gov.br/", tipo: "oficial", categoria: "federal", obrigatoria: true },
  { chave: "lai_respostas", nome: "Busca de Pedidos e Respostas da LAI", url: "https://buscalai.cgu.gov.br/", tipo: "oficial", categoria: "federal", obrigatoria: true },
  { chave: "mapa_brasil_transparente", nome: "Mapa Brasil Transparente", url: "https://mbt.cgu.gov.br/", tipo: "oficial", categoria: "federal", obrigatoria: true },
  { chave: "mapa_osc", nome: "Mapa das Organizações da Sociedade Civil", url: "https://mapaosc.ipea.gov.br/", tipo: "oficial", categoria: "federal", obrigatoria: true },
  { chave: "tesouro_transparente", nome: "Tesouro Transparente", url: "https://www.tesourotransparente.gov.br/", tipo: "oficial", categoria: "federal", obrigatoria: true },
  { chave: "tesouro_nacional", nome: "Portal do Tesouro Nacional", url: "https://www.gov.br/tesouronacional/", tipo: "oficial", categoria: "federal", obrigatoria: true },
  { chave: "compras_gov", nome: "Compras.gov.br", url: "https://www.gov.br/compras/pt-br", tipo: "oficial", categoria: "federal", obrigatoria: true },
  { chave: "pncp", nome: "Portal Nacional de Contratações Públicas", url: "https://pncp.gov.br/", tipo: "oficial", categoria: "federal", obrigatoria: true },
  { chave: "transferegov", nome: "Transferegov / Plataforma +Brasil", url: "https://www.transferegov.sistema.gov.br/", tipo: "oficial", categoria: "federal", obrigatoria: true },
  { chave: "tse_dados_abertos", nome: "TSE Dados Abertos", url: "https://www.tse.jus.br/eleicoes/estatisticas/repositorio-de-dados-eleitorais-1/repositorio-de-dados-eleitorais", tipo: "oficial", categoria: "eleitoral_justica", obrigatoria: true },
  { chave: "tse_divulgacandcontas", nome: "TSE DivulgaCandContas", url: "https://divulgacandcontas.tse.jus.br/", tipo: "oficial", categoria: "eleitoral_justica", obrigatoria: true },
  { chave: "tres", nome: "TREs", url: "https://www.tse.jus.br/o-tse/tribunais-regionais-eleitorais", tipo: "oficial", categoria: "eleitoral_justica", obrigatoria: true },
  { chave: "cnj_datajud", nome: "CNJ DataJud", url: "https://datajud-wiki.cnj.jus.br/", tipo: "oficial", categoria: "eleitoral_justica", obrigatoria: true },
  { chave: "stf_corte_aberta", nome: "STF Corte Aberta", url: "https://transparencia.stf.jus.br/extensions/corte_aberta/corte_aberta.html", tipo: "oficial", categoria: "eleitoral_justica", obrigatoria: true },
  { chave: "stj_dados_abertos", nome: "STJ Dados Abertos", url: "https://www.stj.jus.br/sites/portalp/Paginas/Transparencia/Dados-abertos.aspx", tipo: "oficial", categoria: "eleitoral_justica", obrigatoria: true },
  { chave: "cnmp", nome: "CNMP", url: "https://www.cnmp.mp.br/portal/dados-abertos", tipo: "oficial", categoria: "eleitoral_justica", obrigatoria: true },
  { chave: "diarios_oficiais", nome: "Diários Oficiais", url: "https://www.in.gov.br/", tipo: "oficial", categoria: "eleitoral_justica", obrigatoria: true },
  { chave: "camara_dados_abertos", nome: "Câmara dos Deputados Dados Abertos", url: "https://dadosabertos.camara.leg.br/", tipo: "oficial", categoria: "legislativo", obrigatoria: true },
  { chave: "camara_transparencia", nome: "Câmara Transparência", url: "https://www.camara.leg.br/transparencia/", tipo: "oficial", categoria: "legislativo", obrigatoria: true },
  { chave: "senado_dados_abertos", nome: "Senado Federal Dados Abertos", url: "https://dadosabertos.senado.leg.br/", tipo: "oficial", categoria: "legislativo", obrigatoria: true },
  { chave: "lexml", nome: "LexML / Senado", url: "https://www.lexml.gov.br/", tipo: "oficial", categoria: "legislativo", obrigatoria: true },
  { chave: "assembleias_legislativas", nome: "Assembleias Legislativas", url: "https://www12.senado.leg.br/interlegis/legislativos-estaduais", tipo: "oficial", categoria: "legislativo", obrigatoria: true },
  { chave: "camaras_municipais", nome: "Câmaras Municipais", url: "https://www.gov.br/acessoainformacao/pt-br/rede-transparencia", tipo: "oficial", categoria: "legislativo", obrigatoria: true },
  { chave: "portais_estaduais_municipais", nome: "Portais de Transparência estaduais e municipais", url: "https://www.gov.br/acessoainformacao/pt-br/rede-transparencia", tipo: "oficial", categoria: "estadual_municipal", obrigatoria: true },
  { chave: "sic_estaduais", nome: "Portais SIC estaduais", url: "https://www.gov.br/acessoainformacao/pt-br/rede-transparencia", tipo: "oficial", categoria: "estadual_municipal", obrigatoria: true },
  { chave: "receita_dados_abertos", nome: "Receita Federal Dados Abertos", url: "https://dados.gov.br/dados/conjuntos-dados/cadastro-nacional-da-pessoa-juridica---cnpj", tipo: "oficial", categoria: "economico_societario", obrigatoria: true },
  { chave: "receita_beneficiario_final", nome: "Receita Federal Beneficiário Final", url: "https://www.gov.br/receitafederal/pt-br", tipo: "oficial", categoria: "economico_societario", obrigatoria: true },
  { chave: "orgaos_reguladores", nome: "Catálogos de órgãos reguladores", url: "https://dados.gov.br/", tipo: "oficial", categoria: "economico_societario", obrigatoria: true },
  { chave: "base_dos_dados", nome: "Base dos Dados", url: "https://basedosdados.org/", tipo: "nao_oficial", categoria: "intermediaria", obrigatoria: true },
  { chave: "transparencia_internacional_brasil", nome: "Transparência Internacional Brasil", url: "https://transparenciainternacional.org.br/", tipo: "nao_oficial", categoria: "intermediaria", obrigatoria: true },
  { chave: "transparencia_brasil", nome: "Transparência Brasil", url: "https://www.transparencia.org.br/", tipo: "nao_oficial", categoria: "intermediaria", obrigatoria: true },
  { chave: "fiquem_sabendo", nome: "Fiquem Sabendo / WikiLAI", url: "https://www.fiquemsabendo.com.br/", tipo: "nao_oficial", categoria: "intermediaria", obrigatoria: true },
  { chave: "jornalismo_dados", nome: "Jornalismo de dados e bases estruturadas", url: "https://g1.globo.com/", tipo: "nao_oficial", categoria: "intermediaria", obrigatoria: true },
  { chave: "programaria", nome: "PrograMaria", url: "https://www.programaria.org/", tipo: "nao_oficial", categoria: "intermediaria", obrigatoria: true },
  { chave: "github_espelhos_dados", nome: "Projetos no GitHub com espelhos de dados abertos", url: "https://github.com/", tipo: "nao_oficial", categoria: "intermediaria", obrigatoria: true },
  { chave: "observatorios_civis", nome: "Organizações civis e observatórios", url: "https://ok.org.br/", tipo: "nao_oficial", categoria: "intermediaria", obrigatoria: true },
  { chave: "internet_archive", nome: "Wayback Machine / Internet Archive", url: "https://web.archive.org/", tipo: "nao_oficial", categoria: "intermediaria", obrigatoria: true },
];

const TRUSTED_NEWS_SOURCES = [
  "g1",
  "globo",
  "folha de s.paulo",
  "folha",
  "estadao",
  "o estado de s. paulo",
  "uol",
  "cnn brasil",
  "valor economico",
  "bbc news brasil",
  "agencia brasil",
  "congresso em foco",
  "poder360",
  "metropoles",
  "reuters",
  "afp",
  "nexo jornal",
  "agencia publica",
  "uol noticias",
];

const NEGATIVE_NEWS_KEYWORDS = [
  "corrup",
  "propina",
  "lavagem",
  "fraude",
  "desvio",
  "improbidade",
  "investiga",
  "investigado",
  "inquerito",
  "denuncia",
  "denunciado",
  "reu",
  "suspeit",
  "irregular",
  "escandalo",
  "cassad",
  "operacao",
  "peculato",
  "busca e apreensao",
];

const SENSITIVE_SPENDING_KEYWORDS = [
  "fretamento",
  "aeronaves",
  "divulgacao",
  "combust",
  "consultoria",
  "locacao",
  "passagem aerea",
];

const SENSITIVE_NEWS_TOPICS: Array<{ label: string; keywords: string[] }> = [
  { label: "Investigacao", keywords: ["investiga", "inquerito", "operacao", "busca e apreensao"] },
  { label: "Processo judicial", keywords: ["processo", "reu", "acao", "denuncia", "denunciado"] },
  { label: "Corrupcao e fraude", keywords: ["corrup", "propina", "fraude", "lavagem", "desvio", "peculato"] },
  { label: "Cassacao e inelegibilidade", keywords: ["cassad", "ineleg", "impugn", "condena"] },
  { label: "Irregularidade administrativa", keywords: ["irregular", "improbidade", "suspeit"] },
];

const TSE_PHOTO_ELECTION_CODES: Record<number, number[]> = {
  2024: [619, 620],
  2022: [544, 545],
  2020: [426],
  2018: [297],
};

declare global {
  var __transBrasilPoliticiansSyncPromise: Promise<void> | undefined;
  var __transBrasilPoliticianDossierRefreshPromise: Promise<void> | undefined;
  var __transBrasilPoliticianDossierRefreshInterval: NodeJS.Timeout | undefined;
}

const politicianDetailRefreshPromises = new Map<string, Promise<void>>();
const politicianDetailResponseCache = new Map<
  string,
  { expiresAt: number; updatedAt: string; value: PoliticianDetailResponse }
>();
const POLITICIAN_DETAIL_CACHE_MS = 5 * 60 * 1000;
const politicianResolverCache = new Map<
  string,
  { expiresAt: number; value: PoliticianEntityResolutionResponse }
>();
const POLITICIAN_RESOLVER_CACHE_MS = 10 * 60 * 1000;
const ENABLE_BACKGROUND_POLITICIAN_ENRICH = false;
let politicianPrewarmStarted = false;
const DEFAULT_DOSSIER_REFRESH_INTERVAL_MS = 24 * 60 * 60 * 1000;
const DEFAULT_DOSSIER_REFRESH_STARTUP_DELAY_MS = 30 * 1000;
const DEFAULT_DOSSIER_REFRESH_BATCH_LIMIT = 250;

type PoliticianListFilters = {
  search?: string;
  party?: string;
  state?: string;
  house?: string;
  activeOnly?: boolean;
  page?: number;
  pageSize?: number;
};

type PoliticianListResult = {
  items: PoliticianListItem[];
  meta: {
    page: number;
    pageSize: number;
    total: number;
    totalPages: number;
  };
};

type PoliticianFacetsResult = {
  parties: string[];
  states: string[];
};

const politicianListCache = new Map<
  string,
  { expiresAt: number; value: PoliticianListResult }
>();
const politicianListTotalCache = new Map<string, { expiresAt: number; total: number }>();
let politicianFacetsCache:
  | { expiresAt: number; value: PoliticianFacetsResult }
  | undefined;
let requiredSourceCatalogEnsured = false;

function buildPoliticianListCacheKey(filters: PoliticianListFilters) {
  return JSON.stringify({
    search: filters.search?.trim() ?? "",
    party: filters.party ?? "",
    state: filters.state ?? "",
    house: filters.house ?? "",
    activeOnly: Boolean(filters.activeOnly),
    page: Math.max(1, filters.page ?? 1),
    pageSize: Math.min(100, Math.max(12, filters.pageSize ?? 24)),
  });
}

function buildPoliticianListTotalCacheKey(filters: PoliticianListFilters) {
  return JSON.stringify({
    search: filters.search?.trim() ?? "",
    party: filters.party ?? "",
    state: filters.state ?? "",
    house: filters.house ?? "",
    activeOnly: Boolean(filters.activeOnly),
  });
}

function getCachedPoliticianList(key: string) {
  const cached = politicianListCache.get(key);
  if (!cached) return undefined;
  if (cached.expiresAt <= Date.now()) {
    politicianListCache.delete(key);
    return undefined;
  }
  return cached.value;
}

function setCachedPoliticianList(key: string, value: PoliticianListResult) {
  if (politicianListCache.size >= POLITICIAN_LIST_CACHE_MAX_ENTRIES) {
    const oldestKey = politicianListCache.keys().next().value;
    if (oldestKey) {
      politicianListCache.delete(oldestKey);
    }
  }

  politicianListCache.set(key, {
    expiresAt: Date.now() + POLITICIAN_LIST_CACHE_MS,
    value,
  });
}

function getCachedPoliticianListTotal(key: string) {
  const cached = politicianListTotalCache.get(key);
  if (!cached) return undefined;
  if (cached.expiresAt <= Date.now()) {
    politicianListTotalCache.delete(key);
    return undefined;
  }
  return cached.total;
}

function setCachedPoliticianListTotal(key: string, total: number) {
  politicianListTotalCache.set(key, {
    expiresAt: Date.now() + POLITICIAN_LIST_TOTAL_CACHE_MS,
    total,
  });
}

function getCachedPoliticianFacets() {
  if (!politicianFacetsCache) return undefined;
  if (politicianFacetsCache.expiresAt <= Date.now()) {
    politicianFacetsCache = undefined;
    return undefined;
  }
  return politicianFacetsCache.value;
}

function setCachedPoliticianFacets(value: PoliticianFacetsResult) {
  politicianFacetsCache = {
    expiresAt: Date.now() + POLITICIAN_FACETS_CACHE_MS,
    value,
  };
}

const PARTY_IDEOLOGY: Record<string, string> = {
  PT: "centro-esquerda",
  PSOL: "esquerda",
  PCdoB: "esquerda",
  PSB: "centro-esquerda",
  PDT: "centro-esquerda",
  PV: "centro-esquerda",
  REDE: "centro-esquerda",
  MDB: "centro",
  PSD: "centro",
  PSDB: "centro",
  CIDADANIA: "centro",
  AVANTE: "centro",
  SOLIDARIEDADE: "centro",
  PODEMOS: "centro-direita",
  UNIÃO: "centro-direita",
  "UNIÃO BRASIL": "centro-direita",
  PP: "centro-direita",
  REPUBLICANOS: "direita",
  PL: "direita",
  NOVO: "direita liberal",
};

const REGIONS: Record<string, string> = {
  AC: "Norte",
  AL: "Nordeste",
  AP: "Norte",
  AM: "Norte",
  BA: "Nordeste",
  CE: "Nordeste",
  DF: "Centro-Oeste",
  ES: "Sudeste",
  GO: "Centro-Oeste",
  MA: "Nordeste",
  MT: "Centro-Oeste",
  MS: "Centro-Oeste",
  MG: "Sudeste",
  PA: "Norte",
  PB: "Nordeste",
  PR: "Sul",
  PE: "Nordeste",
  PI: "Nordeste",
  RJ: "Sudeste",
  RN: "Nordeste",
  RS: "Sul",
  RO: "Norte",
  RR: "Norte",
  SC: "Sul",
  SP: "Sudeste",
  SE: "Nordeste",
  TO: "Norte",
};

const tseCsvCache = new Map<string, Record<string, string>[]>();

function slugify(value: string) {
  return value
    .normalize("NFD")
    .replace(/[\u0300-\u036f]/g, "")
    .toLowerCase()
    .replace(/[^a-z0-9]+/g, "-")
    .replace(/^-+|-+$/g, "");
}

function normalizeText(value: string | null | undefined) {
  return (value ?? "")
    .normalize("NFD")
    .replace(/[\u0300-\u036f]/g, "")
    .replace(/\s+/g, " ")
    .trim()
    .toLowerCase();
}

function levenshteinDistance(left: string, right: string) {
  if (left === right) return 0;
  if (!left.length) return right.length;
  if (!right.length) return left.length;

  const previous = Array.from({ length: right.length + 1 }, (_, index) => index);
  const current = new Array<number>(right.length + 1).fill(0);

  for (let leftIndex = 1; leftIndex <= left.length; leftIndex += 1) {
    current[0] = leftIndex;
    for (let rightIndex = 1; rightIndex <= right.length; rightIndex += 1) {
      const substitutionCost = left[leftIndex - 1] === right[rightIndex - 1] ? 0 : 1;
      current[rightIndex] = Math.min(
        current[rightIndex - 1] + 1,
        previous[rightIndex] + 1,
        previous[rightIndex - 1] + substitutionCost,
      );
    }

    for (let index = 0; index < current.length; index += 1) {
      previous[index] = current[index];
    }
  }

  return previous[right.length];
}

function similarityScore(left: string, right: string) {
  if (!left || !right) return 0;
  const distance = levenshteinDistance(left, right);
  const length = Math.max(left.length, right.length);
  if (length === 0) return 1;
  return 1 - distance / length;
}

function stableHash(value: unknown) {
  return createHash("sha256").update(JSON.stringify(value ?? null)).digest("hex");
}

function inferPrimarySourceName(row: DbPoliticianRow) {
  if (row.source_house === "camara") return "Câmara dos Deputados";
  if (row.source_house === "senado") return "Senado Federal";
  if (row.source_house === "seed") return "Seed editorial TransBrasil";
  return "Tribunal Superior Eleitoral";
}

function inferPrimarySourceUrl(row: DbPoliticianRow) {
  if (row.source_url) return row.source_url;
  if (row.source_house === "camara") return "https://dadosabertos.camara.leg.br/";
  if (row.source_house === "senado") return "https://dadosabertos.senado.leg.br/";
  if (row.source_house === "seed") return "https://www.gov.br/planalto/pt-br";
  return "https://www.tse.jus.br/eleicoes/estatisticas/repositorio-de-dados-eleitorais-1/repositorio-de-dados-eleitorais";
}

function formatFieldValue(value: unknown): string | number | boolean | null {
  if (value === null || value === undefined) return null;
  if (typeof value === "string" || typeof value === "number" || typeof value === "boolean") {
    return value;
  }
  if (Array.isArray(value)) {
    return value.length > 0 ? JSON.stringify(value) : null;
  }
  return JSON.stringify(value);
}

function normalizeCpf(cpf: string | null | undefined) {
  if (!cpf) return null;
  const digits = cpf.replace(/\D/g, "");
  return digits.length === 11 ? digits : null;
}

function parseBrazilianNumber(value: string | null | undefined) {
  if (!value) return 0;
  const normalized = value
    .replace(/[^\d,.-]/g, "")
    .replace(/\./g, "")
    .replace(",", ".")
    .trim();
  const parsed = Number(normalized);
  return Number.isFinite(parsed) ? parsed : 0;
}

function parseCsvLine(line: string) {
  const values: string[] = [];
  let current = "";
  let inQuotes = false;

  for (let index = 0; index < line.length; index += 1) {
    const char = line[index];
    const next = line[index + 1];

    if (char === '"') {
      if (inQuotes && next === '"') {
        current += '"';
        index += 1;
      } else {
        inQuotes = !inQuotes;
      }
      continue;
    }

    if (char === ";" && !inQuotes) {
      values.push(current);
      current = "";
      continue;
    }

    current += char;
  }

  values.push(current);
  return values.map((value) => value.trim());
}

function parseCsvRecords(text: string) {
  const lines = text
    .split(/\r?\n/)
    .map((line) => line.trim())
    .filter(Boolean);
  if (lines.length === 0) return [];

  const headers = parseCsvLine(lines[0]);
  return lines.slice(1).map((line) => {
    const values = parseCsvLine(line);
    return headers.reduce<Record<string, string>>((record, header, index) => {
      record[header] = values[index] ?? "";
      return record;
    }, {});
  });
}

async function ensureTseZipCached(url: string, filename: string) {
  fs.mkdirSync(TSE_CACHE_DIR, { recursive: true });
  const filePath = path.join(TSE_CACHE_DIR, filename);

  try {
    const stats = fs.statSync(filePath);
    if (Date.now() - stats.mtimeMs < TSE_CACHE_MAX_AGE_MS) {
      return filePath;
    }
  } catch (_error) {
    // download below
  }

  const response = await axios.get<ArrayBuffer>(url, {
    responseType: "arraybuffer",
    timeout: 120000,
  });
  fs.writeFileSync(filePath, Buffer.from(response.data));
  return filePath;
}

async function loadTseCsvRecords(entryName: string, url: string, filename: string) {
  const cacheKey = `${filename}:${entryName}`;
  const cached = tseCsvCache.get(cacheKey);
  if (cached) {
    return cached;
  }

  const zipPath = await ensureTseZipCached(url, filename);
  const zip = new AdmZip(zipPath);
  const entry = zip.getEntry(entryName);
  if (!entry) {
    tseCsvCache.set(cacheKey, []);
    return [];
  }

  const text = zip.readAsText(entry, "latin1");
  const records = parseCsvRecords(text);
  tseCsvCache.set(cacheKey, records);
  return records;
}

function officeMatchesTse(row: DbPoliticianRow, cargo: string | null | undefined) {
  const normalizedCargo = normalizeText(cargo);
  return row.source_house === "camara"
    ? normalizedCargo === "deputado federal"
    : normalizedCargo === "senador";
}

async function lookupTseCandidate(row: DbPoliticianRow) {
  if (!row.state) return null;

  const records = await loadTseCsvRecords(
    `consulta_cand_2022_${row.state}.csv`,
    TSE_DATASETS.candidatos(2022),
    "consulta_cand_2022.zip",
  );

  const targets = [
    normalizeText(row.full_name),
    normalizeText(row.display_name),
  ].filter(Boolean);

  let bestMatch: Record<string, string> | null = null;
  let bestScore = 0;

  for (const record of records) {
    if (record.SG_UF !== row.state || !officeMatchesTse(row, record.DS_CARGO)) {
      continue;
    }

    const names = [
      normalizeText(record.NM_CANDIDATO),
      normalizeText(record.NM_URNA_CANDIDATO),
      normalizeText(record.NM_SOCIAL_CANDIDATO),
    ];

    let score = 0;
    for (const target of targets) {
      if (!target) continue;
      if (names.includes(target)) score = Math.max(score, 100);
      else if (names.some((name) => name.includes(target) || target.includes(name))) {
        score = Math.max(score, 70);
      }
    }

    if (
      row.party_acronym &&
      normalizeText(record.SG_PARTIDO) === normalizeText(row.party_acronym)
    ) {
      score += 10;
    }

    if (score > bestScore) {
      bestScore = score;
      bestMatch = record;
    }
  }

  return bestScore >= 70 ? bestMatch : null;
}

async function lookupTseAssets(row: DbPoliticianRow, candidateId: string | null | undefined) {
  if (!row.state || !candidateId) return [];
  const records = await loadTseCsvRecords(
    `bem_candidato_2022_${row.state}.csv`,
    TSE_DATASETS.bens(2022),
    "bem_candidato_2022.zip",
  );
  return records.filter((record) => record.SQ_CANDIDATO === candidateId);
}

async function lookupTseAssetsByYear(
  year: number,
  state: string | null | undefined,
  candidateId: string | null | undefined,
) {
  if (!state || !candidateId) return [];
  const records = await loadTseCsvRecords(
    `bem_candidato_${year}_${state}.csv`,
    TSE_DATASETS.bens(year),
    `bem_candidato_${year}.zip`,
  );
  return records.filter((record) => record.SQ_CANDIDATO === candidateId);
}

async function loadTseCampaignRecordsByYear(
  year: number,
  state: string | null | undefined,
  prefix: string,
) {
  const normalizedState = state && state !== "BR" ? state : "BRASIL";
  const entryCandidates = [
    `${prefix}_${year}_${normalizedState}.csv`,
    `${prefix}_${year}_BRASIL.csv`,
  ];

  for (const entryName of entryCandidates) {
    const records = await loadTseCsvRecords(
      entryName,
      TSE_DATASETS.prestacaoContas(year),
      `prestacao_de_contas_eleitorais_candidatos_${year}.zip`,
    );
    if (records.length > 0) {
      return records;
    }
  }

  return [];
}

async function lookupTseCampaignFinanceByYear(
  year: number,
  state: string | null | undefined,
  candidateId: string | null | undefined,
) {
  if (!candidateId) {
    return {
      receitas: [],
      doadoresOriginarios: [],
      despesasContratadas: [],
      despesasPagas: [],
    };
  }

  const [receitas, doadoresOriginarios, despesasContratadas] = await Promise.all([
    loadTseCampaignRecordsByYear(year, state, "receitas_candidatos"),
    loadTseCampaignRecordsByYear(year, state, "receitas_candidatos_doador_originario"),
    loadTseCampaignRecordsByYear(year, state, "despesas_contratadas_candidatos"),
  ]);
  const candidateReceitas = receitas.filter((record) => record.SQ_CANDIDATO === candidateId);
  const receitaIds = new Set(candidateReceitas.map((record) => record.SQ_RECEITA).filter(Boolean));

  return {
    receitas: candidateReceitas,
    doadoresOriginarios: doadoresOriginarios.filter((record) => receitaIds.has(record.SQ_RECEITA)),
    despesasContratadas: despesasContratadas.filter((record) => record.SQ_CANDIDATO === candidateId),
    despesasPagas: [] as Record<string, string>[],
  };
}

function formatMoney(value: number) {
  return `R$ ${value.toLocaleString("pt-BR", {
    minimumFractionDigits: 2,
    maximumFractionDigits: 2,
  })}`;
}

function parseFlexibleDate(dateString: string | null | undefined) {
  if (!dateString) return null;

  const brazilianMatch = dateString.match(/^(\d{2})\/(\d{2})\/(\d{4})$/);
  if (brazilianMatch) {
    const [, day, month, year] = brazilianMatch;
    const parsed = new Date(`${year}-${month}-${day}T00:00:00`);
    return Number.isNaN(parsed.getTime()) ? null : parsed;
  }

  const parsed = new Date(dateString);
  return Number.isNaN(parsed.getTime()) ? null : parsed;
}

function calculateAge(dateString: string | null | undefined) {
  const birthDate = parseFlexibleDate(dateString);
  if (!birthDate) return null;

  const today = new Date();
  let age = today.getFullYear() - birthDate.getFullYear();
  const monthDiff = today.getMonth() - birthDate.getMonth();
  const dayDiff = today.getDate() - birthDate.getDate();
  if (monthDiff < 0 || (monthDiff === 0 && dayDiff < 0)) {
    age -= 1;
  }
  return age;
}

function getRegion(uf: string | null | undefined) {
  return uf ? REGIONS[uf] ?? null : null;
}

function nowIso() {
  return new Date().toISOString();
}

function ideologyForParty(acronym: string | null | undefined) {
  if (!acronym) return "indefinida";
  return PARTY_IDEOLOGY[acronym.toUpperCase()] ?? "indefinida";
}

function normalizeElectoralStatus(value: string | null | undefined) {
  const normalized = (value ?? "").trim();
  if (!normalized || normalized === "#NE") {
    return "Nao informado";
  }
  return normalized;
}

function buildNewsSearchQuery(name: string, officeTitle: string, state: string | null | undefined) {
  const cleanName = name.trim();
  const office = normalizeText(officeTitle);
  let qualifier = "";

  if (office.includes("vereador")) qualifier = "vereador";
  else if (office.includes("prefeito")) qualifier = "prefeito";
  else if (office.includes("presidente")) qualifier = "presidente";
  else if (office.includes("governador")) qualifier = "governador";
  else if (office.includes("senador")) qualifier = "senador";
  else if (office.includes("deputado federal")) qualifier = "\"deputado federal\"";
  else if (office.includes("deputado estadual")) qualifier = "\"deputado estadual\"";
  else if (officeTitle) qualifier = `"${officeTitle}"`;

  return [`"${cleanName}"`, qualifier, state ? `"${state}"` : ""].filter(Boolean).join(" ");
}

function newsMatchesPoliticianName(title: string, name: string) {
  const normalizedTitle = normalizeText(title);
  const tokens = normalizeText(name)
    .split(" ")
    .filter((token) => token.length >= 3);

  if (tokens.length === 0) return true;

  const lastToken = tokens[tokens.length - 1];
  const firstToken = tokens[0];

  return (
    normalizedTitle.includes(`${firstToken} ${lastToken}`) ||
    normalizedTitle.includes(lastToken) ||
    tokens.filter((token) => normalizedTitle.includes(token)).length >= 2
  );
}

function inferSensitiveNewsTopic(title: string) {
  const normalized = normalizeText(title);
  return (
    SENSITIVE_NEWS_TOPICS.find((topic) =>
      topic.keywords.some((keyword) => normalized.includes(keyword)),
    ) ?? null
  );
}

function section(
  status: PoliticianSection["status"],
  resumo: string,
  itens: PoliticianSection["itens"] = [],
): PoliticianSection {
  return { status, resumo, itens };
}

function notIntegratedSection(label: string) {
  return section(
    "unavailable",
    `${label} ainda não foi integrado com uma base pública estruturada nesta versão.`,
    ["Sem evidência consolidada em fonte pública aberta vinculada automaticamente."],
  );
}

function searchedButEmptySection(label: string, sourceLabel: string | string[]) {
  const sourceLabels = Array.isArray(sourceLabel) ? sourceLabel : [sourceLabel];
  const normalizedSources = [...new Set(sourceLabels.map((item) => item.trim()).filter(Boolean))];
  return section(
    "partial",
    `${label} foi pesquisado em bases públicas oficiais, mas esta leitura não localizou registros estruturados confiáveis para preenchimento automático.`,
    normalizedSources.length > 1
      ? [`Fontes priorizadas nesta coleta: ${normalizedSources.join("; ")}.`]
      : [`Fonte consultada: ${normalizedSources[0]}.`],
  );
}

function formatDateTime(value: string | null | undefined) {
  if (!value) return null;
  const date = new Date(value);
  if (Number.isNaN(date.getTime())) return value;
  return date.toLocaleString("pt-BR");
}

function economicAgendaMatches(text: string | null | undefined) {
  const normalized = normalizeText(text);
  if (!normalized) return false;
  return [
    "econom",
    "orcament",
    "tribut",
    "fiscal",
    "credito",
    "microcredito",
    "industr",
    "comerc",
    "infraestrutura",
    "empre",
    "agric",
    "financ",
    "desenvolvimento",
  ].some((keyword) => normalized.includes(keyword));
}

function summarizeTsePatrimony(assets: Record<string, string>[]) {
  if (assets.length === 0) {
    return searchedButEmptySection("Patrimônio declarado ao TSE", [
      "TSE Dados Abertos",
      "TSE DivulgaCandContas",
    ]);
  }

  const total = assets.reduce((sum, asset) => sum + parseBrazilianNumber(asset.VR_BEM_CANDIDATO), 0);
  const topItems = [...assets]
    .sort(
      (left, right) =>
        parseBrazilianNumber(right.VR_BEM_CANDIDATO) - parseBrazilianNumber(left.VR_BEM_CANDIDATO),
    )
    .slice(0, 5)
    .map(
      (asset) =>
        `${asset.DS_TIPO_BEM_CANDIDATO}: ${asset.DS_BEM_CANDIDATO} (${formatMoney(parseBrazilianNumber(asset.VR_BEM_CANDIDATO))})`,
    );

  return section(
    "available",
    `O TSE registra ${assets.length} bem(ns) declarados pelo candidato encontrado na eleição de 2022, totalizando ${formatMoney(total)}.`,
    topItems,
  );
}

function summarizeCompaniesFromAssets(assets: Record<string, string>[]) {
  const companyAssets = assets.filter((asset) => {
    const haystack = `${asset.DS_TIPO_BEM_CANDIDATO} ${asset.DS_BEM_CANDIDATO}`;
    return /societ|quot|cota|empresa|participa|capital/i.test(haystack);
  });

  if (companyAssets.length === 0) {
    return searchedButEmptySection("Empresas ligadas ao político", [
      "TSE Dados Abertos",
      "TSE DivulgaCandContas",
      "Receita Federal / dados societários públicos",
    ]);
  }

  return section(
    "available",
    "Foram encontrados bens declarados ao TSE com indícios de participação societária ou vínculo empresarial.",
    companyAssets.slice(0, 5).map((asset) => `${asset.DS_BEM_CANDIDATO} (${asset.DS_TIPO_BEM_CANDIDATO})`),
  );
}

function maskDocument(value: string | null | undefined) {
  if (!value) return null;
  const digits = value.replace(/\D/g, "");
  if (digits.length <= 4) return digits || null;
  return `${digits.slice(0, 2)}***${digits.slice(-2)}`;
}

function summarizeCampaignFinance(
  year: number,
  campaignFinance: {
    receitas: Record<string, string>[];
    doadoresOriginarios: Record<string, string>[];
    despesasContratadas: Record<string, string>[];
  },
) {
  const totalReceitas = campaignFinance.receitas.reduce(
    (sum, item) => sum + parseBrazilianNumber(item.VR_RECEITA),
    0,
  );
  const totalDespesas = campaignFinance.despesasContratadas.reduce(
    (sum, item) => sum + parseBrazilianNumber(item.VR_DESPESA_CONTRATADA),
    0,
  );

  const groupedDoadores = new Map<
    string,
    {
      nome: string;
      documento: string | null;
      valor: number;
      fonte: string;
    }
  >();
  for (const receita of campaignFinance.receitas) {
    const key = receita.NR_CPF_CNPJ_DOADOR || receita.NM_DOADOR || receita.SQ_RECEITA;
    const current = groupedDoadores.get(key) ?? {
      nome: receita.NM_DOADOR_RFB || receita.NM_DOADOR || "Doador não identificado",
      documento: maskDocument(receita.NR_CPF_CNPJ_DOADOR),
      valor: 0,
      fonte: receita.DS_FONTE_RECEITA || "Receita declarada",
    };
    current.valor += parseBrazilianNumber(receita.VR_RECEITA);
    groupedDoadores.set(key, current);
  }

  const groupedFornecedores = new Map<
    string,
    {
      nome: string;
      documento: string | null;
      valor: number;
      categoria: string;
      uf: string | null;
    }
  >();
  for (const despesa of campaignFinance.despesasContratadas) {
    const key = despesa.NR_CPF_CNPJ_FORNECEDOR || despesa.NM_FORNECEDOR || despesa.SQ_DESPESA;
    const current = groupedFornecedores.get(key) ?? {
      nome: despesa.NM_FORNECEDOR_RFB || despesa.NM_FORNECEDOR || "Fornecedor não identificado",
      documento: maskDocument(despesa.NR_CPF_CNPJ_FORNECEDOR),
      valor: 0,
      categoria: despesa.DS_ORIGEM_DESPESA || despesa.DS_CNAE_FORNECEDOR || "Despesa contratada",
      uf: despesa.SG_UF_FORNECEDOR && despesa.SG_UF_FORNECEDOR !== "#NULO#" ? despesa.SG_UF_FORNECEDOR : null,
    };
    current.valor += parseBrazilianNumber(despesa.VR_DESPESA_CONTRATADA);
    groupedFornecedores.set(key, current);
  }

  const topDoadores = [...groupedDoadores.values()]
    .sort((left, right) => right.valor - left.valor)
    .slice(0, 6);
  const topFornecedores = [...groupedFornecedores.values()]
    .sort((left, right) => right.valor - left.valor)
    .slice(0, 6);

  if (
    campaignFinance.receitas.length === 0 &&
    campaignFinance.despesasContratadas.length === 0 &&
    campaignFinance.doadoresOriginarios.length === 0
  ) {
    return searchedButEmptySection("Doações recebidas", [
      "TSE Dados Abertos",
      "TSE DivulgaCandContas",
    ]);
  }

  const topDoadoresOriginarios = campaignFinance.doadoresOriginarios
    .slice(0, 4)
    .map((item) => ({
      label: "Fonte oficial: doador originário",
      value: formatMoney(parseBrazilianNumber(item.VR_RECEITA)),
      descricao: `${item.NM_DOADOR_ORIGINARIO || "Doador originário"} • documento ${maskDocument(item.NR_CPF_CNPJ_DOADOR_ORIGINARIO) ?? "indisponível"} • ${item.DS_RECEITA || "descrição indisponível"}`,
      url: TSE_DATASETS.prestacaoContas(year),
    }));

  return section(
    "available",
    `O TSE registra ${campaignFinance.receitas.length} receita(s) e ${campaignFinance.despesasContratadas.length} despesa(s) contratada(s) para a campanha encontrada em ${year}. Receitas somam ${formatMoney(totalReceitas)} e despesas contratadas somam ${formatMoney(totalDespesas)}.`,
    [
      {
        label: "Fonte oficial: resumo de campanha",
        value: `${topDoadores.length} doador(es) e ${topFornecedores.length} fornecedor(es) relevantes`,
        descricao: `Prestação de contas eleitoral do TSE. Receitas ${formatMoney(totalReceitas)} • Despesas ${formatMoney(totalDespesas)}.`,
        url: TSE_DATASETS.prestacaoContas(year),
      },
      ...topDoadores.map((doador) => ({
        label: `Fonte oficial: doador ${doador.nome}`,
        value: formatMoney(doador.valor),
        descricao: `${doador.fonte} • documento ${doador.documento ?? "indisponível"}`,
        url: TSE_DATASETS.prestacaoContas(year),
      })),
      ...topDoadoresOriginarios,
      ...topFornecedores.map((fornecedor) => ({
        label: `Fonte oficial: fornecedor ${fornecedor.nome}`,
        value: formatMoney(fornecedor.valor),
        descricao: `${fornecedor.categoria}${fornecedor.uf ? ` • ${fornecedor.uf}` : ""} • documento ${fornecedor.documento ?? "indisponível"}`,
        url: TSE_DATASETS.prestacaoContas(year),
      })),
    ],
  );
}

function normalizeDigits(value: string | null | undefined) {
  return (value ?? "").replace(/\D/g, "");
}

function formatDateBasic(date: Date) {
  return `${date.getFullYear()}${String(date.getMonth() + 1).padStart(2, "0")}${String(
    date.getDate(),
  ).padStart(2, "0")}`;
}

function subtractDays(baseDate: Date, days: number) {
  const next = new Date(baseDate);
  next.setDate(next.getDate() - days);
  return next;
}

function normalizeCompanyName(value: string | null | undefined) {
  return normalizeText(value)
    .replace(/\b(ltda|eireli|me|epp|sa|s a|s\/a|limitada|sociedade anonima|cooperativa|associacao)\b/g, " ")
    .replace(/\s+/g, " ")
    .trim();
}

function companyNamesMatch(left: string | null | undefined, right: string | null | undefined) {
  const normalizedLeft = normalizeCompanyName(left);
  const normalizedRight = normalizeCompanyName(right);
  if (!normalizedLeft || !normalizedRight) {
    return false;
  }

  if (normalizedLeft === normalizedRight) {
    return true;
  }

  if (normalizedLeft.length >= 18 && normalizedRight.includes(normalizedLeft)) {
    return true;
  }

  if (normalizedRight.length >= 18 && normalizedLeft.includes(normalizedRight)) {
    return true;
  }
  return false;
}

async function fetchPncpConsulta<T = any>(pathName: string, params: Record<string, string | number | null | undefined>) {
  const search = new URLSearchParams();
  for (const [key, value] of Object.entries(params)) {
    if (value === null || value === undefined || value === "") continue;
    search.set(key, String(value));
  }

  const url = `https://pncp.gov.br/api/consulta${pathName}?${search.toString()}`;
  const response = await axios.get<T>(url, {
    timeout: 25000,
    headers: {
      "User-Agent": PUBLIC_DATA_USER_AGENT,
    },
  });
  return response.data;
}

function extractLinkedCampaignSuppliers(campaignFinance: {
  despesasContratadas: Record<string, string>[];
}) {
  const grouped = new Map<
    string,
    {
      nome: string;
      documento: string | null;
      valor: number;
      categoria: string;
    }
  >();

  for (const despesa of campaignFinance.despesasContratadas) {
    const document = normalizeDigits(despesa.NR_CPF_CNPJ_FORNECEDOR);
    const name = despesa.NM_FORNECEDOR_RFB || despesa.NM_FORNECEDOR || "";
    const key = document || normalizeCompanyName(name) || despesa.SQ_DESPESA;
    if (!key) continue;

    const current = grouped.get(key) ?? {
      nome: name || "Fornecedor nao identificado",
      documento: document || null,
      valor: 0,
      categoria: despesa.DS_ORIGEM_DESPESA || despesa.DS_CNAE_FORNECEDOR || "Despesa contratada",
    };
    current.valor += parseBrazilianNumber(despesa.VR_DESPESA_CONTRATADA);
    grouped.set(key, current);
  }

  return [...grouped.values()]
    .sort((left, right) => right.valor - left.valor)
    .slice(0, 12);
}

async function fetchPncpContractsByLinkedSuppliers(campaignFinance: {
  despesasContratadas: Record<string, string>[];
}) {
  const suppliers = extractLinkedCampaignSuppliers(campaignFinance);
  if (suppliers.length === 0) {
    return [];
  }

  const supplierDocs = new Set(suppliers.map((item) => item.documento).filter(Boolean));
  const supplierNames = suppliers.map((item) => item.nome).filter(Boolean);
  const today = new Date();
  const dataFinal = formatDateBasic(today);
  const dataInicial = formatDateBasic(subtractDays(today, 365));
  const pages = [1, 2];

  const responses = await Promise.all(
    pages.map((pagina) =>
      fetchPncpConsulta<{ data?: any[] }>("/v1/contratos", {
        dataInicial,
        dataFinal,
        pagina,
        tamanhoPagina: 500,
      }).catch(() => ({ data: [] })),
    ),
  );

  const matches = new Map<string, { contract: any; matchedSupplier: string | null }>();
  for (const response of responses) {
    for (const contract of safeArray<any>(response?.data)) {
      const supplierDocument = normalizeDigits(contract.niFornecedor);
      const supplierName = contract.nomeRazaoSocialFornecedor ?? null;
      const matchedSupplier =
        suppliers.find((item) => item.documento && supplierDocument && item.documento === supplierDocument)?.nome ??
        supplierNames.find((name) => companyNamesMatch(name, supplierName)) ??
        null;
      if (!matchedSupplier) continue;
      matches.set(contract.numeroControlePNCP ?? `${contract.numeroContratoEmpenho}-${contract.sequencialContrato}`, {
        contract,
        matchedSupplier,
      });
    }
  }

  return [...matches.values()].slice(0, 8);
}

async function fetchPncpPurchasesMentioningPolitician(
  name: string,
  state: string | null | undefined,
) {
  if (!state) {
    return [];
  }

  const today = new Date();
  const dataFinal = formatDateBasic(today);
  const dataInicial = formatDateBasic(subtractDays(today, 180));
  const modalities = [1, 2, 3, 4, 5, 6, 7, 8];

  const responses = await Promise.all(
    modalities.map((codigoModalidadeContratacao) =>
      fetchPncpConsulta<{ data?: any[] }>("/v1/contratacoes/publicacao", {
        dataInicial,
        dataFinal,
        codigoModalidadeContratacao,
        uf: state,
        pagina: 1,
        tamanhoPagina: 50,
      }).catch(() => ({ data: [] })),
    ),
  );

  const matches = new Map<string, any>();
  for (const response of responses) {
    for (const purchase of safeArray<any>(response?.data)) {
      const haystack = `${purchase.objetoCompra ?? ""} ${purchase.informacaoComplementar ?? ""}`;
      if (getNameMatchStrength(haystack, name) < 2) continue;
      matches.set(purchase.numeroControlePNCP ?? `${purchase.anoCompra}-${purchase.sequencialCompra}`, purchase);
    }
  }

  return [...matches.values()].slice(0, 8);
}

async function buildPncpSectionsForPolitician(
  name: string,
  state: string | null | undefined,
  campaignFinance: {
    despesasContratadas: Record<string, string>[];
  },
) {
  const [contracts, purchases] = await Promise.all([
    fetchPncpContractsByLinkedSuppliers(campaignFinance).catch(() => []),
    fetchPncpPurchasesMentioningPolitician(name, state).catch(() => []),
  ]);

  const contratosPublicos =
    contracts.length > 0
      ? section(
          "available",
          `O PNCP retornou ${contracts.length} contrato(s) recentes com fornecedor ligado a nomes/CNPJs ja presentes na prestacao de contas oficial do TSE deste perfil.`,
          contracts.map(({ contract, matchedSupplier }) => ({
            label: `Fonte oficial: PNCP contrato ${contract.numeroContratoEmpenho ?? contract.numeroControlePNCP ?? "sem numero"}`,
            value:
              contract.valorGlobal != null
                ? formatMoney(Number(contract.valorGlobal))
                : contract.valorInicial != null
                  ? formatMoney(Number(contract.valorInicial))
                  : "Valor indisponivel",
            descricao: `${contract.nomeRazaoSocialFornecedor ?? "Fornecedor nao identificado"} • vinculo por documento ou nome empresarial de alta similaridade com fornecedor presente na prestacao de contas do TSE (${matchedSupplier ?? "correspondencia nominal"}) • ${contract.orgaoEntidade?.razaoSocial ?? "Orgao nao informado"} • ${contract.objetoContrato ?? contract.informacaoComplementar ?? "Objeto nao informado"}`,
            url: contract.urlCipi || null,
          })),
        )
      : searchedButEmptySection("Contratos públicos ligados ao político", [
          "PNCP",
          "TSE DivulgaCandContas",
          "Compras.gov.br",
          "Transferegov",
        ]);

  const licitacoes =
    purchases.length > 0
      ? section(
          "available",
          `O PNCP localizou ${purchases.length} licitacao(oes) ou contratacao(oes) recentes com mencao nominal aderente ao politico no objeto oficial publicado.`,
          purchases.map((purchase) => ({
            label: `Fonte oficial: PNCP contratação ${purchase.numeroCompra ?? purchase.numeroControlePNCP ?? "sem numero"}`,
            value:
              purchase.valorTotalEstimado != null
                ? formatMoney(Number(purchase.valorTotalEstimado))
                : purchase.valorTotalHomologado != null
                  ? formatMoney(Number(purchase.valorTotalHomologado))
                  : purchase.situacaoCompraNome ?? "Valor indisponivel",
            descricao: `${purchase.orgaoEntidade?.razaoSocial ?? "Orgao nao informado"} • ${purchase.modalidadeNome ?? "Modalidade nao informada"} • ${purchase.objetoCompra ?? purchase.informacaoComplementar ?? "Objeto nao informado"}`,
            url: purchase.linkSistemaOrigem ?? purchase.linkProcessoEletronico ?? null,
          })),
        )
      : searchedButEmptySection("Licitacoes ligadas ao politico", [
          "PNCP",
          "Compras.gov.br",
          "Portal da Transparencia",
        ]);

  return {
    contratosPublicos,
    licitacoes,
  };
}

function decodeHtml(value: string) {
  return value
    .replace(/&amp;/g, "&")
    .replace(/&lt;/g, "<")
    .replace(/&gt;/g, ">")
    .replace(/&#39;/g, "'")
    .replace(/&quot;/g, '"');
}

function extractXmlValue(chunk: string, tag: string) {
  return (
    chunk.match(new RegExp(`<${tag}><!\\[CDATA\\[(.*?)\\]\\]><\\/${tag}>`))?.[1] ??
    chunk.match(new RegExp(`<${tag}[^>]*>(.*?)<\\/${tag}>`))?.[1] ??
    ""
  );
}

function isTrustedNewsSource(source: string | null | undefined) {
  const normalized = normalizeText(source);
  return TRUSTED_NEWS_SOURCES.some((candidate) => normalized.includes(normalizeText(candidate)));
}

function buildNameTokens(name: string | null | undefined) {
  return normalizeText(name)
    .split(" ")
    .map((token) => token.trim())
    .filter((token) => token.length >= 3);
}

function getNameMatchStrength(title: string, name: string) {
  const normalizedTitle = normalizeText(title);
  const tokens = buildNameTokens(name);
  if (tokens.length === 0) {
    return 0;
  }

  const firstToken = tokens[0];
  const lastToken = tokens[tokens.length - 1];
  const matches = tokens.filter((token) => normalizedTitle.includes(token)).length;

  if (normalizedTitle.includes(`${firstToken} ${lastToken}`)) {
    return 3;
  }

  if (matches >= 3 || (matches >= 2 && normalizedTitle.includes(lastToken))) {
    return 2;
  }

  if (matches >= 2) {
    return 1;
  }

  return 0;
}

function headlineHasNegativeSignal(title: string | null | undefined) {
  const normalized = normalizeText(title);
  return NEGATIVE_NEWS_KEYWORDS.some((keyword) => normalized.includes(keyword));
}

function sectionHasSensitiveSpendingSignals(sectionData: PoliticianSection) {
  if (sectionData.status !== "available") {
    return false;
  }

  return sectionData.itens.some((item) => {
    if (typeof item === "string") {
      return SENSITIVE_SPENDING_KEYWORDS.some((keyword) =>
        normalizeText(item).includes(keyword),
      );
    }

    const haystack = normalizeText(`${item.label} ${item.descricao ?? ""}`);
    return SENSITIVE_SPENDING_KEYWORDS.some((keyword) => haystack.includes(keyword));
  });
}

function countMeaningfulSectionItems(sectionData: PoliticianSection) {
  if (sectionData.status !== "available") {
    return 0;
  }

  return sectionData.itens.filter((item) => {
    if (typeof item !== "string") {
      return true;
    }

    const normalized = normalizeText(item);
    return (
      !normalized.startsWith("fonte consultada:") &&
      !normalized.startsWith("fontes consultadas:") &&
      !normalized.startsWith("fontes priorizadas nesta coleta:")
    );
  }).length;
}

function countCorroboratedSectionItems(sectionData: PoliticianSection) {
  if (sectionData.status !== "available" && sectionData.status !== "partial") {
    return 0;
  }

  return sectionData.itens.filter((item) => {
    if (typeof item === "string") {
      return false;
    }

    const normalizedValue = normalizeText(item.value ?? "");
    const normalizedLabel = normalizeText(item.label ?? "");
    if (normalizedLabel.startsWith("fonte nao oficial")) {
      return normalizedValue.includes("confirmado em");
    }

    return true;
  }).length;
}

function extractCampaignFinanceMetricsFromSection(sectionData: PoliticianSection) {
  const metrics = {
    receitaTotal: null as number | null,
    despesaTotal: null as number | null,
    quantidadeReceitas: null as number | null,
    quantidadeDespesas: null as number | null,
    quantidadeDoadores: null as number | null,
    quantidadeFornecedores: null as number | null,
  };

  const resumo = sectionData.resumo ?? "";
  const resumoMatch = resumo.match(
    /O TSE registra\s+(\d+)\s+receita\(s\)\s+e\s+(\d+)\s+despesa\(s\)\s+contratada\(s\).*?Receitas somam\s+(R\$\s*[\d\.\,]+)\s+e despesas contratadas somam\s+(R\$\s*[\d\.\,]+)/i,
  );
  if (resumoMatch) {
    metrics.quantidadeReceitas = Number(resumoMatch[1]);
    metrics.quantidadeDespesas = Number(resumoMatch[2]);
    metrics.receitaTotal = parseBrazilianNumber(resumoMatch[3]);
    metrics.despesaTotal = parseBrazilianNumber(resumoMatch[4]);
  }

  const summaryItem = sectionData.itens.find(
    (item) =>
      typeof item !== "string" &&
      normalizeText(item.label).includes("fonte oficial: resumo de campanha"),
  );
  if (summaryItem && typeof summaryItem !== "string") {
    const countMatch = (summaryItem.value ?? "").match(/(\d+)\s+doador\(es\)\s+e\s+(\d+)\s+fornecedor\(es\)/i);
    if (countMatch) {
      metrics.quantidadeDoadores = Number(countMatch[1]);
      metrics.quantidadeFornecedores = Number(countMatch[2]);
    }
  }

  return metrics;
}

function analyzeNewsSignals(news: PoliticianNewsItem[]) {
  const trustedNews = news.filter((item) => isTrustedNewsSource(item.source));
  const negativeTrustedNews = trustedNews.filter((item) => headlineHasNegativeSignal(item.title));
  const uniqueSources = new Set(trustedNews.map((item) => normalizeText(item.source))).size;

  return {
    trustedCount: trustedNews.length,
    negativeCount: negativeTrustedNews.length,
    corroboratedNegativeCount:
      uniqueSources > 1 ? negativeTrustedNews.length : Math.min(negativeTrustedNews.length, 1),
    sourceDiversity: uniqueSources,
  };
}

function buildNewsAnalysisSection(
  news: PoliticianNewsItem[],
  officialDocs: Array<{ label: string; url?: string | null; descricao?: string | null }>,
) {
  const trustedNews = news.filter((item) => isTrustedNewsSource(item.source));
  const groupedTopics = new Map<
    string,
    { label: string; sources: Set<string>; items: PoliticianNewsItem[] }
  >();

  for (const item of trustedNews) {
    const topic = inferSensitiveNewsTopic(item.title);
    if (!topic) continue;

    const key = topic.label;
    const existing = groupedTopics.get(key) ?? {
      label: topic.label,
      sources: new Set<string>(),
      items: [],
    };
    existing.sources.add(item.source);
    existing.items.push(item);
    groupedTopics.set(key, existing);
  }

  const officialItems = officialDocs
    .filter((doc) => doc.url || doc.descricao)
    .map((doc) => ({
      label: `Documento oficial: ${doc.label}`,
      value: "Documento oficial",
      descricao: doc.descricao ?? "Base primaria usada para cruzamento e validacao.",
      url: doc.url ?? null,
    }));

  const corroboratedItems = [...groupedTopics.values()]
    .filter((entry) => entry.sources.size >= 2)
    .map((entry) => ({
      label: `Ponto sensivel: ${entry.label}`,
      value: `Confirmado em ${entry.sources.size} fontes`,
      descricao: `Corroboracao minima atendida entre fontes jornalisticas confiaveis: ${[
        ...entry.sources,
      ].join(", ")}.`,
      url: entry.items[0]?.link ?? null,
    }));

  const journalisticItems = trustedNews.slice(0, 6).map((item) => {
    const topic = inferSensitiveNewsTopic(item.title);
    const sourceCount = topic ? groupedTopics.get(topic.label)?.sources.size ?? 1 : 1;

    return {
      label: `Contexto jornalistico: ${item.title}`,
      value: sourceCount >= 2 ? `Confirmado em ${sourceCount} fontes` : "Fonte unica",
      descricao:
        sourceCount >= 2
          ? `Veiculo: ${item.source}. O tema aparece em mais de uma fonte confiavel.`
          : `Veiculo: ${item.source}. Mantido apenas como contexto, sem corroboracao minima para fato sensivel.`,
      url: item.link,
    };
  });

  const allItems = [...officialItems, ...corroboratedItems, ...journalisticItems];

  if (allItems.length === 0) {
    return section(
      "partial",
      "Nao foi possivel cruzar contexto jornalistico confiavel com documentos oficiais nesta leitura.",
      [],
    );
  }

  return section(
    corroboratedItems.length > 0 ? "available" : "partial",
    corroboratedItems.length > 0
      ? `Foram encontrados ${corroboratedItems.length} ponto(s) sensivel(is) com corroboracao minima e ${officialItems.length} documento(s) oficial(is) usados no cruzamento.`
      : `A leitura separa ${officialItems.length} documento(s) oficial(is) de contexto jornalistico. Fatos sensiveis de fonte unica nao entram como confirmacao forte.`,
    allItems,
  );
}

async function urlExists(url: string) {
  try {
    const response = await axios.get(url, {
      timeout: 12000,
      responseType: "stream",
      validateStatus: () => true,
    });
    response.data?.destroy?.();
    return response.status >= 200 && response.status < 300;
  } catch (_error) {
    return false;
  }
}

function buildTsePhotoCandidates(year: number, state: string | null | undefined, sqcand: string) {
  const electionCodes = TSE_PHOTO_ELECTION_CODES[year] ?? [];
  const normalizedState = (state ?? "").toLowerCase();
  const folders = [normalizedState, "br", "zz"].filter(Boolean);

  return electionCodes.flatMap((code) =>
    folders.map(
      (folder) =>
        `https://resultados.tse.jus.br/oficial/ele${year}/${code}/fotos/${folder}/${sqcand}.jpeg`,
    ),
  );
}

async function fetchWikipediaPhotoUrl(name: string) {
  const searchUrl = `https://pt.wikipedia.org/w/api.php?action=query&list=search&srsearch=${encodeURIComponent(
    name,
  )}&format=json&origin=*`;

  try {
    const searchResponse = await axios.get(searchUrl, {
      timeout: 15000,
      headers: { "User-Agent": PUBLIC_DATA_USER_AGENT },
    });
    const firstResult = searchResponse.data?.query?.search?.[0];
    const title = firstResult?.title;
    if (!title) return null;

    const summaryUrl = `https://pt.wikipedia.org/api/rest_v1/page/summary/${encodeURIComponent(title)}`;
    const summaryResponse = await axios.get(summaryUrl, {
      timeout: 15000,
      headers: { "User-Agent": PUBLIC_DATA_USER_AGENT },
    });

    return (
      summaryResponse.data?.thumbnail?.source ??
      summaryResponse.data?.originalimage?.source ??
      null
    );
  } catch (_error) {
    return null;
  }
}

async function fetchWikipediaContext(name: string) {
  const searchVariants = Array.from(
    new Set(
      [name, name.replace(/\s+/g, " ").trim(), normalizeText(name)]
        .map((item) => item.trim())
        .filter((item) => item.length >= 3),
    ),
  );

  for (const searchTerm of searchVariants) {
    const searchUrl = `https://pt.wikipedia.org/w/api.php?action=query&list=search&srsearch=${encodeURIComponent(
      searchTerm,
    )}&format=json&origin=*`;

    try {
      const searchResponse = await axios.get(searchUrl, { timeout: 15000 });
      const results = safeArray<any>(searchResponse.data?.query?.search).slice(0, 5);

      for (const result of results) {
        const title = result?.title;
        if (!title) continue;

        try {
          const summaryUrl = `https://pt.wikipedia.org/api/rest_v1/page/summary/${encodeURIComponent(title)}`;
          const summaryResponse = await axios.get(summaryUrl, {
            timeout: 15000,
            headers: { "User-Agent": PUBLIC_DATA_USER_AGENT },
          });
          const pageUrl =
            summaryResponse.data?.content_urls?.desktop?.page ??
            `https://pt.wikipedia.org/wiki/${encodeURIComponent(title.replace(/ /g, "_"))}`;

          return {
            title,
            description: summaryResponse.data?.description ?? null,
            extract: summaryResponse.data?.extract ?? null,
            pageUrl,
            wikibaseItem: summaryResponse.data?.wikibase_item ?? null,
          };
        } catch (_error) {
          continue;
        }
      }
    } catch (_error) {
      continue;
    }
  }

  try {
    const response = await axios.get(
      `https://www.wikidata.org/w/api.php?action=wbsearchentities&search=${encodeURIComponent(
        normalizeText(name),
      )}&language=pt&format=json&origin=*`,
      {
        timeout: 15000,
        headers: { "User-Agent": PUBLIC_DATA_USER_AGENT },
      },
    );
    const entityId = response.data?.search?.[0]?.id;
    if (!entityId) return null;

    const entity = await fetchWikidataEntity(entityId);
    const wikipediaTitle = entity?.sitelinks?.ptwiki?.title ?? null;
    if (!wikipediaTitle) {
      return {
        title: response.data?.search?.[0]?.label ?? name,
        description: response.data?.search?.[0]?.description ?? null,
        extract: null,
        pageUrl: null,
        wikibaseItem: entityId,
      };
    }

    const summaryUrl = `https://pt.wikipedia.org/api/rest_v1/page/summary/${encodeURIComponent(wikipediaTitle)}`;
    const summaryResponse = await axios.get(summaryUrl, {
      timeout: 15000,
      headers: { "User-Agent": PUBLIC_DATA_USER_AGENT },
    });
    const pageUrl =
      summaryResponse.data?.content_urls?.desktop?.page ??
      `https://pt.wikipedia.org/wiki/${encodeURIComponent(wikipediaTitle.replace(/ /g, "_"))}`;

    return {
      title: wikipediaTitle,
      description: summaryResponse.data?.description ?? response.data?.search?.[0]?.description ?? null,
      extract: summaryResponse.data?.extract ?? null,
      pageUrl,
      wikibaseItem: summaryResponse.data?.wikibase_item ?? entityId,
    };
  } catch (_error) {
    return null;
  }
}

async function fetchWikidataEntity(entityId: string | null | undefined) {
  if (!entityId) return null;

  try {
    const response = await axios.get(
      `https://www.wikidata.org/wiki/Special:EntityData/${encodeURIComponent(entityId)}.json`,
      {
        timeout: 15000,
        headers: { "User-Agent": PUBLIC_DATA_USER_AGENT },
      },
    );
    return response.data?.entities?.[entityId] ?? null;
  } catch (_error) {
    return null;
  }
}

function extractWikidataTime(entity: any, property: string) {
  const time = entity?.claims?.[property]?.[0]?.mainsnak?.datavalue?.value?.time;
  if (!time || typeof time !== "string") return null;
  const match = time.match(/^\+(\d{4})-(\d{2})-(\d{2})T/);
  return match ? `${match[1]}-${match[2]}-${match[3]}` : null;
}

function extractWikidataEntityId(entity: any, property: string) {
  return entity?.claims?.[property]?.[0]?.mainsnak?.datavalue?.value?.id ?? null;
}

async function fetchWikidataLabel(entityId: string | null | undefined) {
  if (!entityId) return null;

  try {
    const response = await axios.get(
      `https://www.wikidata.org/wiki/Special:EntityData/${encodeURIComponent(entityId)}.json`,
      {
        timeout: 15000,
        headers: { "User-Agent": PUBLIC_DATA_USER_AGENT },
      },
    );
    const entity = response.data?.entities?.[entityId];
    return (
      entity?.labels?.pt?.value ??
      entity?.labels?.["pt-br"]?.value ??
      entity?.labels?.en?.value ??
      null
    );
  } catch (_error) {
    return null;
  }
}

function inferStateFromPlaceLabel(placeLabel: string | null | undefined) {
  if (!placeLabel) return null;
  const normalized = normalizeText(placeLabel);
  const mapping: Record<string, string> = {
    acre: "AC",
    alagoas: "AL",
    amapa: "AP",
    amazonas: "AM",
    bahia: "BA",
    ceara: "CE",
    "distrito federal": "DF",
    "espirito santo": "ES",
    goias: "GO",
    maranhao: "MA",
    "mato grosso": "MT",
    "mato grosso do sul": "MS",
    "minas gerais": "MG",
    para: "PA",
    paraiba: "PB",
    parana: "PR",
    pernambuco: "PE",
    piaui: "PI",
    "rio de janeiro": "RJ",
    "rio grande do norte": "RN",
    "rio grande do sul": "RS",
    rondonia: "RO",
    roraima: "RR",
    "santa catarina": "SC",
    "sao paulo": "SP",
    sergipe: "SE",
    tocantins: "TO",
    garanhuns: "PE",
    caetes: "PE",
  };

  for (const [label, uf] of Object.entries(mapping)) {
    if (normalized.includes(label)) return uf;
  }

  return null;
}

function parsePortugueseDate(value: string | null | undefined) {
  if (!value) return null;

  const months: Record<string, string> = {
    janeiro: "01",
    fevereiro: "02",
    marco: "03",
    março: "03",
    abril: "04",
    maio: "05",
    junho: "06",
    julho: "07",
    agosto: "08",
    setembro: "09",
    outubro: "10",
    novembro: "11",
    dezembro: "12",
  };

  const normalized = normalizeText(value);
  const match = normalized.match(/(\d{1,2}) de ([a-zç]+) de (\d{4})/);
  if (!match) return null;

  const [, day, monthLabel, year] = match;
  const month = months[monthLabel];
  if (!month) return null;

  return `${year}-${month}-${day.padStart(2, "0")}`;
}

function extractBirthInfoFromText(text: string | null | undefined) {
  if (!text) return { birthDate: null as string | null, birthCity: null as string | null };

  const match = text.match(/\(([^,]+),\s*([^)]*\d{4})\)/);
  if (!match) {
    return { birthDate: null, birthCity: null };
  }

  const birthCity = match[1]?.trim() ?? null;
  const birthDate = parsePortugueseDate(match[2]?.trim() ?? null);
  return { birthDate, birthCity };
}

async function fetchGoogleNews(
  name: string,
  officeTitle = "",
  state: string | null | undefined = null,
): Promise<PoliticianNewsItem[]> {
  try {
    const query = encodeURIComponent(buildNewsSearchQuery(name, officeTitle, state));
    const url = `https://news.google.com/rss/search?q=${query}&hl=pt-BR&gl=BR&ceid=BR:pt-419`;
    const response = await axios.get<string>(url, { responseType: "text", timeout: 15000 });
    const xml = response.data;
    const items = [...xml.matchAll(/<item>([\s\S]*?)<\/item>/g)].slice(0, 20);

    const parsed = items.map((match) => {
      const chunk = match[1];
      const title = decodeHtml(extractXmlValue(chunk, "title"));
      const link = decodeHtml(extractXmlValue(chunk, "link"));
      const pubDate = extractXmlValue(chunk, "pubDate") || null;
      const source = decodeHtml(extractXmlValue(chunk, "source")) || "Google News";

      return {
        title,
        link,
        source,
        publishedAt: pubDate ? new Date(pubDate).toISOString() : null,
      };
    });

    const trusted = parsed.filter((item) => isTrustedNewsSource(item.source));
    const dedupeBase = trusted.length > 0 ? trusted : parsed;
    const seen = new Set<string>();

    return dedupeBase
      .filter((item) => {
        const key = normalizeText(item.title);
        if (!key || seen.has(key)) return false;
        seen.add(key);
        return newsMatchesPoliticianName(item.title, name);
      })
      .slice(0, 10);
  } catch (_error) {
    return [];
  }
}

async function fetchGoogleNewsByTopic(
  name: string,
  officeTitle: string,
  state: string | null | undefined,
  topic: string,
  options?: {
    requireStrongNameMatch?: boolean;
    strictKeywords?: string[];
  },
): Promise<PoliticianNewsItem[]> {
  try {
    const query = encodeURIComponent(`${buildNewsSearchQuery(name, officeTitle, state)} ${topic}`);
    const url = `https://news.google.com/rss/search?q=${query}&hl=pt-BR&gl=BR&ceid=BR:pt-419`;
    const response = await axios.get<string>(url, { responseType: "text", timeout: 15000 });
    const xml = response.data;
    const items = [...xml.matchAll(/<item>([\s\S]*?)<\/item>/g)].slice(0, 20);

    const parsed = items.map((match) => {
      const chunk = match[1];
      const title = decodeHtml(extractXmlValue(chunk, "title"));
      const link = decodeHtml(extractXmlValue(chunk, "link"));
      const pubDate = extractXmlValue(chunk, "pubDate") || null;
      const source = decodeHtml(extractXmlValue(chunk, "source")) || "Google News";

      return {
        title,
        link,
        source,
        publishedAt: pubDate ? new Date(pubDate).toISOString() : null,
      };
    });

    const trusted = parsed.filter((item) => isTrustedNewsSource(item.source));
    const seen = new Set<string>();
    return trusted
      .filter((item) => {
        const key = normalizeText(item.title);
        if (!key || seen.has(key)) return false;
        seen.add(key);
        const matchStrength = getNameMatchStrength(item.title, name);
        if (!newsMatchesPoliticianName(item.title, name)) {
          return false;
        }
        if (options?.requireStrongNameMatch && matchStrength < 2) {
          return false;
        }
        if (options?.strictKeywords?.length) {
          const normalizedTitle = normalizeText(item.title);
          if (!options.strictKeywords.some((keyword) => normalizedTitle.includes(normalizeText(keyword)))) {
            return false;
          }
        }
        return true;
      })
      .slice(0, 8);
  } catch (_error) {
    return [];
  }
}

function sectionHasStructuredData(sectionData: PoliticianSection) {
  return countMeaningfulSectionItems(sectionData) > 0;
}

function nonOfficialReliability(hasCorroboration: boolean) {
  return hasCorroboration ? "media" : "baixa";
}

function buildAiFactFromHeadline(topic: string, title: string) {
  const normalizedTitle = title.replace(/\s+/g, " ").trim();
  const donationMatch = normalizedTitle.match(
    /(doa[cç][aã]o|doou|recebeu doac[aã]o|arrecad[aã]o).*?(R\$\s?[\d\.,]+)/i,
  );
  if (donationMatch) {
    return `Indicio extraido por IA: registro publico de ${donationMatch[1]} com valor citado de ${donationMatch[2]}.`;
  }

  const familyMatch = normalizedTitle.match(/(filh[oa]|conjuge|espos[ao]|irma[oa]|pai|mae)/i);
  if (familyMatch) {
    return `Indicio extraido por IA: mencao publica sobre relacao familiar (${familyMatch[1]}).`;
  }

  return `Indicio extraido por IA a partir de titulo publico sobre ${topic}: ${normalizedTitle}.`;
}

function buildNonOfficialTopicSection(
  label: string,
  topic: string,
  items: PoliticianNewsItem[],
  options?: {
    requireCorroboration?: boolean;
  },
) {
  if (items.length === 0) {
    return searchedButEmptySection(label, [
      "bases públicas oficiais integradas",
      "fontes externas confiáveis com corroboracao",
    ]);
  }

  const trustedSources = new Set(items.map((item) => item.source));
  const hasCorroboration = trustedSources.size >= 2;
  if (options?.requireCorroboration && !hasCorroboration) {
    return section(
      "partial",
      `${label} foi pesquisado em fontes externas confiáveis, mas ainda não houve corroboracao minima suficiente para tratar os achados como indicio forte. Os links abaixo entram apenas como contexto e nao alteram o entendimento por si sós.`,
      items.slice(0, 3).map((item) => ({
        label: `Contexto nao corroborado: ${item.source}`,
        value: "Fonte unica",
        descricao: buildAiFactFromHeadline(topic, item.title),
        url: item.link,
        origemDados: "busca_web_google_news",
        confiabilidade: "baixa",
      })),
    );
  }

  return section(
    "partial",
    `${label} recebeu complemento contextual por fontes externas confiáveis. Esses itens não substituem registros oficiais e aparecem apenas como contexto público verificável.`,
    items.slice(0, 6).map((item) => ({
      label: `Fonte nao oficial: ${item.source}`,
      value: hasCorroboration ? `Confirmado em ${trustedSources.size} fontes` : "Fonte unica",
      descricao: buildAiFactFromHeadline(topic, item.title),
      url: item.link,
      origemDados: "busca_web_google_news",
      confiabilidade: nonOfficialReliability(hasCorroboration),
    })),
  );
}

async function fetchWikidataRelationLabels(entity: any, property: string, limit = 4) {
  const values = safeArray<any>(entity?.claims?.[property]).slice(0, limit);
  const labels = await Promise.all(
    values.map((claim) => fetchWikidataLabel(claim?.mainsnak?.datavalue?.value?.id ?? null)),
  );
  return labels.filter((label): label is string => Boolean(label));
}

async function enrichDetailSectionsWithFallbacks(
  row: DbPoliticianRow,
  detail: PoliticianProfileDetail,
) {
  const wikiContext = await fetchWikipediaContext(row.full_name ?? row.display_name);
  const wikidataEntity = await fetchWikidataEntity(wikiContext?.wikibaseItem);

  if (!sectionHasStructuredData(detail.familiaresLigados) && wikidataEntity) {
    const [parents, spouse, children] = await Promise.all([
      fetchWikidataRelationLabels(wikidataEntity, "P22", 2).then(async (fatherSide) => [
        ...fatherSide,
        ...(await fetchWikidataRelationLabels(wikidataEntity, "P25", 2)),
      ]),
      fetchWikidataRelationLabels(wikidataEntity, "P26", 2),
      fetchWikidataRelationLabels(wikidataEntity, "P40", 3),
    ]);

    const familyItems = [
      ...parents.map((name) => ({
        label: "Fonte nao oficial: Wikidata",
        value: "Parentesco público",
        descricao: `Relação familiar pública identificada: ${name}.`,
        url: wikiContext?.pageUrl ?? null,
        origemDados: "wikidata",
        confiabilidade: "media" as const,
      })),
      ...spouse.map((name) => ({
        label: "Fonte nao oficial: Wikidata",
        value: "Cônjuge",
        descricao: `Relação conjugal pública identificada: ${name}.`,
        url: wikiContext?.pageUrl ?? null,
        origemDados: "wikidata",
        confiabilidade: "media" as const,
      })),
      ...children.map((name) => ({
        label: "Fonte nao oficial: Wikidata",
        value: "Filho(a)",
        descricao: `Relação filial pública identificada: ${name}.`,
        url: wikiContext?.pageUrl ?? null,
        origemDados: "wikidata",
        confiabilidade: "media" as const,
      })),
    ];

    if (familyItems.length > 0) {
      detail.familiaresLigados = section(
        "partial",
        "Relações familiares complementadas por base pública não oficial. Essas informações exigem leitura cuidadosa e não substituem registros oficiais.",
        familyItems,
      );
    }
  }

  if (!sectionHasStructuredData(detail.historicoDeTrabalho) && wikidataEntity) {
    const occupations = await fetchWikidataRelationLabels(wikidataEntity, "P106", 4);
    if (occupations.length > 0) {
      detail.historicoDeTrabalho = section(
        "partial",
        "Histórico de trabalho complementado por fonte pública não oficial rastreável.",
        occupations.map((occupation) => ({
          label: "Fonte nao oficial: Wikidata",
          value: "Ocupação pública",
          descricao: occupation,
          url: wikiContext?.pageUrl ?? null,
          origemDados: "wikidata",
          confiabilidade: "media" as const,
        })),
      );
    }
  }

  const topicSections: Array<{
    key:
      | "doacoesRecebidas"
      | "familiaresLigados"
      | "contratosPublicos"
      | "licitacoes"
      | "movimentacoesSuspeitas"
      | "historicoProcessosEInvestigacoes"
      | "processos"
      | "deteccaoProxyEmpresaFachada"
      | "agendasEconomicas";
    label: string;
    topic: string;
    sensitive: boolean;
    strictKeywords?: string[];
  }> = [
    {
      key: "doacoesRecebidas",
      label: "Doações recebidas",
      topic: "doacao campanha empresa doador",
      sensitive: true,
      strictKeywords: ["doa", "campanha", "empresa", "doador"],
    },
    {
      key: "familiaresLigados",
      label: "Familiares ligados",
      topic: "familiares conjuge filhos parentes",
      sensitive: true,
      strictKeywords: ["familia", "conjuge", "filho", "parente"],
    },
    {
      key: "contratosPublicos",
      label: "Contratos públicos ligados ao político",
      topic: "contratos públicos",
      sensitive: true,
      strictKeywords: ["contrato", "contratos", "contratacao", "licitacao"],
    },
    {
      key: "licitacoes",
      label: "Licitações ligadas ao político",
      topic: "licitação contrato",
      sensitive: true,
      strictKeywords: ["licitacao", "pregao", "contrato"],
    },
    {
      key: "movimentacoesSuspeitas",
      label: "Movimentações financeiras suspeitas",
      topic: "movimentação financeira suspeita investigação",
      sensitive: true,
      strictKeywords: ["suspeit", "investig", "operacao", "financeira"],
    },
    {
      key: "historicoProcessosEInvestigacoes",
      label: "Histórico de processos e investigações",
      topic: "investigação processo",
      sensitive: true,
      strictKeywords: ["processo", "investig", "acao", "denuncia"],
    },
    {
      key: "processos",
      label: "Processos",
      topic: "processo judicial",
      sensitive: true,
      strictKeywords: ["processo", "acao", "tribunal", "judicial"],
    },
    {
      key: "deteccaoProxyEmpresaFachada",
      label: "Detecção proxy de empresa de fachada",
      topic: "empresa de fachada contrato",
      sensitive: true,
      strictKeywords: ["empresa", "fachada", "contrato", "laranja"],
    },
    {
      key: "agendasEconomicas",
      label: "Agendas econômicas",
      topic: "economia orçamento tributária desenvolvimento",
      sensitive: false,
      strictKeywords: ["econom", "tribut", "orcament", "desenvolvimento"],
    },
  ];

  const topicResults = await Promise.all(
    topicSections.map(async (target) => {
      if (sectionHasStructuredData(detail[target.key])) {
        return { target, items: [] as PoliticianNewsItem[] };
      }
      const items = await fetchGoogleNewsByTopic(
        row.display_name,
        row.office_title,
        row.state,
        target.topic,
        {
          requireStrongNameMatch: target.sensitive,
          strictKeywords: target.strictKeywords,
        },
      );
      return { target, items };
    }),
  );

  for (const { target, items } of topicResults) {
    if (items.length > 0) {
      detail[target.key] = buildNonOfficialTopicSection(target.label, target.topic, items, {
        requireCorroboration: target.sensitive,
      });
    }
  }

  return detail;
}

async function runProgressiveFieldEnrichment(
  row: DbPoliticianRow,
  detail: PoliticianProfileDetail,
  logger: ReturnType<typeof createFieldAttemptLogger>,
) {
  const referenceName = row.full_name ?? row.display_name;
  const variants = buildResolutionVariants(referenceName).map((item) => item.term);
  const primaryQuery = variants[0] ?? normalizeText(referenceName);

  logger.pushAttempt({
    campo: "dossie_pipeline",
    consulta: primaryQuery,
    fonteNome: "Banco local TransBrasil",
    fonteUrl: null,
    metodo: "banco_local",
    resultado: "preenchido",
    detalhe: "O enriquecimento iniciou a partir do registro persistido no banco local.",
    confidence: 0.9,
  });

  const [wikiContext, googleNews] = await Promise.all([
    withTimeout(fetchWikipediaContext(referenceName), 3000, null),
    withTimeout(fetchGoogleNews(referenceName, row.office_title, row.state), 3000, [] as PoliticianNewsItem[]),
  ]);
  const wikidataEntity = wikiContext?.wikibaseItem
    ? await withTimeout(fetchWikidataEntity(wikiContext.wikibaseItem), 2500, null)
    : null;

  const wikiUrl = wikiContext?.pageUrl ?? null;
  const wikiSourceName = wikiContext?.title ? `Wikipedia (${wikiContext.title})` : "Wikipedia";

  if (!detail.dataNascimento) {
    const birthDate = wikidataEntity ? extractWikidataTime(wikidataEntity, "P569") : null;
    logger.pushAttempt({
      campo: "data_nascimento",
      consulta: `${primaryQuery} data de nascimento`,
      fonteNome: "Wikidata",
      fonteUrl: wikiUrl,
      metodo: "fonte_estruturada",
      resultado: birthDate ? "preenchido" : "vazio",
      detalhe: birthDate
        ? `Data de nascimento encontrada em Wikidata: ${birthDate}.`
        : "Nenhuma data de nascimento estruturada foi encontrada em Wikidata.",
      confidence: birthDate ? 0.82 : 0.18,
    });
    if (birthDate) {
      detail.dataNascimento = birthDate;
      detail.idade = calculateAge(birthDate);
    }
  }

  if (!detail.naturalidade || !detail.estadoNascimento) {
    const birthPlaceId = wikidataEntity ? extractWikidataEntityId(wikidataEntity, "P19") : null;
    const birthPlaceLabel = birthPlaceId
      ? await withTimeout(fetchWikidataLabel(birthPlaceId), 2000, null)
      : null;

    logger.pushAttempt({
      campo: "naturalidade",
      consulta: `${primaryQuery} local de nascimento`,
      fonteNome: "Wikidata",
      fonteUrl: wikiUrl,
      metodo: "fonte_estruturada",
      resultado: birthPlaceLabel ? "preenchido" : "vazio",
      detalhe: birthPlaceLabel
        ? `Naturalidade inferida a partir de P19 em Wikidata: ${birthPlaceLabel}.`
        : "Wikidata nao retornou local de nascimento estruturado.",
      confidence: birthPlaceLabel ? 0.8 : 0.2,
    });

    if (birthPlaceLabel) {
      if (!detail.naturalidade) {
        detail.naturalidade = birthPlaceLabel;
      }
      if (!detail.estadoNascimento) {
        detail.estadoNascimento = inferStateFromPlaceLabel(birthPlaceLabel);
      }
    }
  }

  if (
    (!detail.carreiraPolitica || detail.carreiraPolitica.includes("Perfil rápido")) &&
    (wikiContext?.extract || wikiContext?.description)
  ) {
    logger.pushAttempt({
      campo: "carreira_politica_resumo",
      consulta: `${primaryQuery} biografia politica`,
      fonteNome: wikiSourceName,
      fonteUrl: wikiUrl,
      metodo: "busca_web",
      resultado: "preenchido",
      detalhe: "Resumo biografico complementado por extrato enciclopedico publico.",
      confidence: 0.66,
    });
    detail.carreiraPolitica = wikiContext?.extract ?? wikiContext?.description ?? detail.carreiraPolitica;
  } else {
    logger.pushAttempt({
      campo: "carreira_politica_resumo",
      consulta: `${primaryQuery} biografia politica`,
      fonteNome: wikiSourceName,
      fonteUrl: wikiUrl,
      metodo: "busca_web",
      resultado: wikiContext ? "rejeitado" : "vazio",
      detalhe: wikiContext
        ? "A pagina publica existia, mas nao trouxe resumo melhor do que o ja persistido."
        : "Nenhuma pagina enciclopedica adequada foi localizada para complementar a carreira politica.",
      confidence: wikiContext ? 0.35 : 0.12,
    });
  }

  if (!sectionHasStructuredData(detail.historicoDeTrabalho) && wikidataEntity) {
    const occupations = await withTimeout(fetchWikidataRelationLabels(wikidataEntity, "P106", 5), 2500, [] as string[]);
    logger.pushAttempt({
      campo: "historico_de_trabalho",
      consulta: `${primaryQuery} ocupacao carreira profissional`,
      fonteNome: "Wikidata",
      fonteUrl: wikiUrl,
      metodo: "fonte_estruturada",
      resultado: occupations.length > 0 ? "preenchido" : "vazio",
      detalhe:
        occupations.length > 0
          ? `Ocupacoes publicas encontradas: ${occupations.join(", ")}.`
          : "Nenhuma ocupacao publica estruturada foi localizada em Wikidata.",
      confidence: occupations.length > 0 ? 0.7 : 0.2,
    });
    if (occupations.length > 0) {
      detail.historicoDeTrabalho = section(
        "partial",
        "Historico de trabalho enriquecido por ocupacoes publicas identificadas em fonte estruturada.",
        occupations.map((occupation) => ({
          label: "Fonte estruturada: Wikidata",
          descricao: occupation,
          value: "Ocupacao publica",
          url: wikiUrl,
        })),
      );
    }
  }

  if (!sectionHasStructuredData(detail.familiaresLigados) && wikidataEntity) {
    const [parents, spouses, children] = await Promise.all([
      withTimeout(fetchWikidataRelationLabels(wikidataEntity, "P22", 2), 2000, [] as string[]),
      withTimeout(fetchWikidataRelationLabels(wikidataEntity, "P26", 2), 2000, [] as string[]),
      withTimeout(fetchWikidataRelationLabels(wikidataEntity, "P40", 3), 2000, [] as string[]),
    ]);
    const familyHits = [...parents, ...spouses, ...children];
    logger.pushAttempt({
      campo: "familiares_ligados",
      consulta: `${primaryQuery} familiares conjuge filhos`,
      fonteNome: "Wikidata",
      fonteUrl: wikiUrl,
      metodo: "fonte_estruturada",
      resultado: familyHits.length > 0 ? "preenchido" : "vazio",
      detalhe:
        familyHits.length > 0
          ? `Relacoes publicas encontradas: ${familyHits.join(", ")}.`
          : "Nenhuma relacao familiar publica confiavel foi encontrada em Wikidata.",
      confidence: familyHits.length > 0 ? 0.72 : 0.18,
    });
  }

  if (detail.redesSociais.length === 0 && wikidataEntity) {
    const socialCandidates = [
      ["P856", "Site oficial", (value: string) => value],
      ["P2002", "X / Twitter", (value: string) => `https://x.com/${value}`],
      ["P2003", "Instagram", (value: string) => `https://www.instagram.com/${value}`],
      ["P2013", "Facebook", (value: string) => `https://www.facebook.com/${value}`],
      ["P2397", "YouTube", (value: string) => `https://www.youtube.com/channel/${value}`],
    ] as const;

    const socialProfiles = socialCandidates
      .map(([property, label, formatter]) => {
        const rawValue = extractWikidataString(wikidataEntity, property);
        return rawValue ? { label, url: formatter(rawValue) } : null;
      })
      .filter((item) => Boolean(item)) as Array<{ label: string; url: string }>;

    logger.pushAttempt({
      campo: "redes_sociais",
      consulta: `${primaryQuery} redes sociais oficiais`,
      fonteNome: "Wikidata",
      fonteUrl: wikiUrl,
      metodo: "fonte_estruturada",
      resultado: socialProfiles.length > 0 ? "preenchido" : "vazio",
      detalhe:
        socialProfiles.length > 0
          ? `Perfis publicos identificados: ${socialProfiles.map((profile) => profile.label).join(", ")}.`
          : "Nenhum identificador de rede social foi encontrado em Wikidata.",
      confidence: socialProfiles.length > 0 ? 0.78 : 0.16,
    });
    if (socialProfiles.length > 0) {
      detail.redesSociais = socialProfiles;
    }
  }

  if (detail.ultimasNoticias.length === 0) {
    logger.pushAttempt({
      campo: "ultimas_noticias",
      consulta: buildNewsSearchQuery(referenceName, row.office_title, row.state),
      fonteNome: "Google News",
      fonteUrl: "https://news.google.com/",
      metodo: "busca_web",
      resultado: googleNews.length > 0 ? "preenchido" : "vazio",
      detalhe:
        googleNews.length > 0
          ? `Noticias recentes identificadas em ${googleNews[0].source}.`
          : "Nenhuma noticia recente confiavel foi localizada para este perfil.",
      confidence: googleNews.length > 0 ? 0.64 : 0.14,
    });
    if (googleNews.length > 0) {
      detail.ultimasNoticias = googleNews.slice(0, 10);
    }
  }

  const afterStructured = buildStructuredFields(row, detail);
  const filledKeys = new Set(afterStructured.map((item) => item.campo));
  const attemptedSourceSummary = [
    "banco local",
    "aliases e variantes",
    wikiContext ? "Wikipedia" : null,
    wikidataEntity ? "Wikidata" : null,
    googleNews.length > 0 ? "Google News" : null,
  ]
    .filter(Boolean)
    .join(", ");

  const applicableFields = getApplicableDossierFields(row, detail);
  for (const missingField of applicableFields) {
    if (filledKeys.has(missingField)) {
      continue;
    }
    logger.pushAttempt({
      campo: missingField,
      consulta: primaryQuery,
      fonteNome: "Pipeline multifonte TransBrasil",
      fonteUrl: wikiUrl,
      metodo: "multifonte",
      resultado: "vazio",
      detalhe: `Campo permaneceu sem preenchimento apos tentativas em ${attemptedSourceSummary || "fontes integradas"}.`,
      confidence: 0.05,
    });
  }

  const officialWebsite =
    (wikidataEntity ? extractWikidataString(wikidataEntity, "P856") : null) ??
    row.website ??
    null;

  return {
    attempts: logger.getAttempts(),
    website: officialWebsite,
  };
}

function computeRiskScore({
  sourceHouse,
  negativeNewsCount,
  corroboratedNewsCount,
  hasSensitivePublicSpending,
  currentStatus,
  hasTseHistory,
  hasProcesses,
  hasSuspiciousSignals,
  hasInvestigations,
}: {
  sourceHouse: string;
  negativeNewsCount: number;
  corroboratedNewsCount: number;
  hasSensitivePublicSpending: boolean;
  currentStatus: string | null | undefined;
  hasTseHistory: boolean;
  hasProcesses: boolean;
  hasSuspiciousSignals: boolean;
  hasInvestigations: boolean;
}) {
  let score = sourceHouse === "tse" ? 82 : 88;
  let penalty = 0;

  penalty += Math.min(corroboratedNewsCount * 10, 30);
  penalty += hasSensitivePublicSpending ? 10 : 0;
  penalty += hasProcesses ? 22 : 0;
  penalty += hasInvestigations ? 16 : 0;
  penalty += hasSuspiciousSignals ? 22 : 0;
  penalty += hasTseHistory ? 0 : 6;

  if (currentStatus && !/exerc[íi]cio|titular/i.test(currentStatus)) {
    penalty += 8;
  }

  score = Math.max(8, Math.min(99, score - penalty));

  const nivel = score >= 80 ? "alta" : score >= 55 ? "media" : "baixa";
  const faixas = {
    baixa:
      "Baixa confiabilidade: o cruzamento automatico encontrou sinais publicos relevantes de atencao, como noticias negativas corroboradas, investigacoes, processos, uso sensivel de verba ou outros indicadores de integridade.",
    media:
      "Confiabilidade media: existem alertas publicos ou lacunas relevantes que pedem leitura cuidadosa antes de concluir confianca elevada.",
    alta:
      "Alta confiabilidade: nesta leitura os dados cruzados mostraram menos sinais publicos negativos relevantes e melhor consistencia entre bases oficiais e fontes jornalisticas filtradas.",
  };

  return {
    score,
    nivel,
    explicacao: `${faixas[nivel]} Metricas consideradas: movimentacoes suspeitas, historico de processos e investigacoes, processos, empresas de fachada, uso sensivel de verba publica e noticias de veiculos jornalisticos mais confiaveis. A nota nao substitui decisao judicial e nao representa prova isolada de irregularidade.`,
  };
}

function buildListSummary({
  officeTitle,
  party,
  state,
  sourceHouse,
}: {
  officeTitle: string;
  party: string | null;
  state: string | null;
  sourceHouse: string;
}) {
  const houseLabel =
    sourceHouse === "camara"
      ? "Câmara dos Deputados"
      : sourceHouse === "senado"
        ? "Senado Federal"
        : "TSE / histórico eleitoral";
  return `${officeTitle} em exercício${party ? ` pelo ${party}` : ""}${state ? ` (${state})` : ""}. Dados públicos sincronizados de ${houseLabel}.`;
}

function officePriorityValue(officeTitle: string | null | undefined) {
  const normalized = normalizeText(officeTitle);
  if (normalized === "presidente") return 0;
  if (normalized === "governador") return 1;
  if (normalized === "senador") return 2;
  if (normalized === "deputado federal") return 3;
  if (normalized === "deputado estadual") return 4;
  if (normalized === "prefeito") return 5;
  if (normalized === "vereador") return 6;
  return 7;
}

function computeSeedReliability(record: {
  sourceHouse: string;
  officeTitle: string;
  currentStatus?: string | null;
  partyAcronym?: string | null;
  photoUrl?: string | null;
  fullName?: string | null;
  state?: string | null;
}) {
  let score = record.sourceHouse === "tse" ? 58 : 72;

  score += Math.max(0, 8 - officePriorityValue(record.officeTitle) * 2);
  score += record.photoUrl ? 4 : 0;
  score += record.fullName ? 3 : 0;
  score += record.state ? 2 : 0;
  score += record.partyAcronym ? 2 : 0;

  const normalizedStatus = normalizeElectoralStatus(record.currentStatus);
  if (["APTO", "DEFERIDO", "ELEITO", "EM EXERCICIO", "EM EXERCÍCIO", "TITULAR"].some((item) => normalizeText(normalizedStatus) === normalizeText(item))) {
    score += 6;
  } else if (normalizedStatus !== "Nao informado") {
    score -= 8;
  }

  score = Math.max(18, Math.min(88, score));

  return {
    score,
    nivel: score >= 80 ? "alta" : score >= 55 ? "media" : "baixa",
  };
}

function buildAiSummary({
  name,
  officeTitle,
  party,
  state,
  birthCity,
  mandates,
}: {
  name: string;
  officeTitle: string;
  party: string | null;
  state: string | null;
  birthCity: string | null;
  mandates: PoliticianMandate[];
}) {
  const mandateSummary =
    mandates.length > 0
      ? `Possui ${mandates.length} registro(s) de mandato no histórico carregado.`
      : "Ainda não há histórico completo de mandatos integrado.";

  return `${name} atua como ${officeTitle}${party ? ` pelo partido ${party}` : ""}${state ? ` no estado ${state}` : ""}. ${birthCity ? `Natural de ${birthCity}. ` : ""}${mandateSummary} O dossiê atual reúne fontes públicas oficiais e marca como não verificados os temas sem base estruturada integrada.`;
}

function safeArray<T>(value: T | T[] | null | undefined): T[] {
  if (!value) return [];
  return Array.isArray(value) ? value : [value];
}

async function fetchAllDeputies() {
  let page = 1;
  const results: any[] = [];

  while (true) {
    const response = await axios.get(`${CAMARA_API}/deputados`, {
      params: {
        pagina: page,
        itens: 100,
        ordem: "ASC",
        ordenarPor: "nome",
      },
      timeout: 20000,
    });

    const batch = response.data?.dados ?? [];
    results.push(...batch);

    const nextLink = (response.data?.links ?? []).find((link: any) => link.rel === "next");
    if (!nextLink || batch.length === 0) {
      break;
    }
    page += 1;
  }

  return results;
}

async function fetchCurrentSenators() {
  const response = await axios.get(`${SENADO_API}/senador/lista/atual.json`, {
    timeout: 25000,
  });

  const parlamentares =
    response.data?.ListaParlamentarEmExercicio?.Parlamentares?.Parlamentar ?? [];
  return safeArray(parlamentares);
}

function saveSyncState(key: string, value: string) {
  const db = openDb();
  db.prepare(
    `
      INSERT INTO sync_state (key, value, updated_at)
      VALUES (?, ?, ?)
      ON CONFLICT(key) DO UPDATE SET
        value = excluded.value,
        updated_at = excluded.updated_at
    `,
  ).run(key, value, nowIso());
  db.close();
}

function getSyncState(key: string) {
  const db = openDb();
  const row = db.prepare("SELECT value, updated_at FROM sync_state WHERE key = ?").get(key) as
    | { value: string; updated_at: string }
    | undefined;
  db.close();
  return row;
}

function ensureRequiredSourceCatalog(db: any) {
  if (requiredSourceCatalogEnsured) {
    return;
  }

  const statement = db.prepare(
    `
      INSERT INTO politician_source_catalog (
        source_key,
        name,
        source_url,
        source_type,
        category,
        required,
        updated_at
      ) VALUES (
        @source_key,
        @name,
        @source_url,
        @source_type,
        @category,
        @required,
        @updated_at
      )
      ON CONFLICT(source_key) DO UPDATE SET
        name = excluded.name,
        source_url = excluded.source_url,
        source_type = excluded.source_type,
        category = excluded.category,
        required = excluded.required,
        updated_at = excluded.updated_at
      WHERE
        politician_source_catalog.name IS NOT excluded.name
        OR politician_source_catalog.source_url IS NOT excluded.source_url
        OR politician_source_catalog.source_type IS NOT excluded.source_type
        OR politician_source_catalog.category IS NOT excluded.category
        OR politician_source_catalog.required IS NOT excluded.required
    `,
  );

  const timestamp = nowIso();
  const runBatch = db.transaction(() => {
    for (const source of REQUIRED_SOURCE_CATALOG) {
      statement.run({
        source_key: source.chave,
        name: source.nome,
        source_url: source.url,
        source_type: source.tipo,
        category: source.categoria,
        required: source.obrigatoria ? 1 : 0,
        updated_at: timestamp,
      });
    }
  });
  runBatch();
  requiredSourceCatalogEnsured = true;
}

function buildStructuredFields(row: DbPoliticianRow, detail: PoliticianProfileDetail): PoliticianStructuredField[] {
  const timestamp = nowIso();
  const campaignFinanceMetrics = extractCampaignFinanceMetricsFromSection(detail.doacoesRecebidas);
  const fields: Array<Omit<PoliticianStructuredField, "coletadoEm">> = [
    {
      campo: "id_publico",
      label: "ID público",
      valor: detail.identificadoresPublicos.idPublico ?? row.external_id,
      fonteNome: inferPrimarySourceName(row),
      fonteUrl: inferPrimarySourceUrl(row),
      fonteTipo: "oficial",
      statusVerificacao: "confirmado",
    },
    {
      campo: "slug",
      label: "Slug",
      valor: row.slug,
      fonteNome: "TransBrasil",
      fonteUrl: null,
      fonteTipo: "nao_oficial",
      statusVerificacao: "confirmado",
    },
    {
      campo: "nome_exibicao",
      label: "Nome de exibição",
      valor: row.display_name,
      fonteNome: inferPrimarySourceName(row),
      fonteUrl: inferPrimarySourceUrl(row),
      fonteTipo: "oficial",
      statusVerificacao: "confirmado",
    },
    {
      campo: "nome_completo",
      label: "Nome completo",
      valor: row.full_name,
      fonteNome: inferPrimarySourceName(row),
      fonteUrl: inferPrimarySourceUrl(row),
      fonteTipo: "oficial",
      statusVerificacao: row.full_name ? "confirmado" : "parcial",
    },
    {
      campo: "foto_url",
      label: "Foto",
      valor: row.photo_url,
      fonteNome: row.photo_url?.includes("wikipedia.org") ? "Wikipedia" : inferPrimarySourceName(row),
      fonteUrl: row.photo_url,
      fonteTipo: row.photo_url?.includes("wikipedia.org") ? "nao_oficial" : "oficial",
      statusVerificacao: row.photo_url ? "confirmado" : "parcial",
    },
    {
      campo: "cargo_principal",
      label: "Cargo principal",
      valor: row.office_title,
      fonteNome: inferPrimarySourceName(row),
      fonteUrl: inferPrimarySourceUrl(row),
      fonteTipo: "oficial",
      statusVerificacao: "confirmado",
    },
    {
      campo: "partido_sigla",
      label: "Partido sigla",
      valor: row.party_acronym,
      fonteNome: inferPrimarySourceName(row),
      fonteUrl: inferPrimarySourceUrl(row),
      fonteTipo: "oficial",
      statusVerificacao: row.party_acronym ? "confirmado" : "parcial",
    },
    {
      campo: "partido_nome",
      label: "Partido nome",
      valor: row.party_name,
      fonteNome: inferPrimarySourceName(row),
      fonteUrl: inferPrimarySourceUrl(row),
      fonteTipo: "oficial",
      statusVerificacao: row.party_name ? "confirmado" : "parcial",
    },
    {
      campo: "estado_sigla",
      label: "Estado",
      valor: row.state,
      fonteNome: inferPrimarySourceName(row),
      fonteUrl: inferPrimarySourceUrl(row),
      fonteTipo: "oficial",
      statusVerificacao: row.state ? "confirmado" : "parcial",
    },
    {
      campo: "regiao",
      label: "Região",
      valor: row.region,
      fonteNome: "TransBrasil",
      fonteUrl: null,
      fonteTipo: "nao_oficial",
      statusVerificacao: row.region ? "confirmado" : "parcial",
    },
    {
      campo: "fonte_principal",
      label: "Fonte principal",
      valor: inferPrimarySourceName(row),
      fonteNome: inferPrimarySourceName(row),
      fonteUrl: inferPrimarySourceUrl(row),
      fonteTipo: "oficial",
      statusVerificacao: "confirmado",
    },
    {
      campo: "status_dossie",
      label: "Status do dossiê",
      valor: row.detail_status,
      fonteNome: "TransBrasil",
      fonteUrl: null,
      fonteTipo: "nao_oficial",
      statusVerificacao: "confirmado",
    },
    {
      campo: "tse_id",
      label: "ID TSE",
      valor: detail.identificadoresPublicos.idNoTse,
      fonteNome: "Tribunal Superior Eleitoral",
      fonteUrl: "https://www.tse.jus.br/",
      fonteTipo: "oficial",
      statusVerificacao: detail.identificadoresPublicos.idNoTse ? "confirmado" : "parcial",
    },
    {
      campo: "numero_candidatura",
      label: "Número de candidatura",
      valor: detail.identificadoresPublicos.numeroCandidatura,
      fonteNome: "Tribunal Superior Eleitoral",
      fonteUrl: "https://divulgacandcontas.tse.jus.br/",
      fonteTipo: "oficial",
      statusVerificacao: detail.identificadoresPublicos.numeroCandidatura ? "confirmado" : "parcial",
    },
    {
      campo: "data_nascimento",
      label: "Data de nascimento",
      valor: detail.dataNascimento,
      fonteNome: detail.historico.itens.some((item) => typeof item !== "string" && item.value === "Wikipedia")
        ? "Wikipedia"
        : inferPrimarySourceName(row),
      fonteUrl: detail.historico.itens.find((item) => typeof item !== "string" && item.value === "Wikipedia") &&
        typeof detail.historico.itens.find((item) => typeof item !== "string" && item.value === "Wikipedia") !== "string"
        ? (detail.historico.itens.find((item) => typeof item !== "string" && item.value === "Wikipedia") as any).url
        : inferPrimarySourceUrl(row),
      fonteTipo: detail.historico.itens.some((item) => typeof item !== "string" && item.value === "Wikipedia")
        ? "nao_oficial"
        : "oficial",
      statusVerificacao: detail.dataNascimento ? "confirmado" : "parcial",
    },
    {
      campo: "idade",
      label: "Idade",
      valor: detail.idade,
      fonteNome: "TransBrasil",
      fonteUrl: null,
      fonteTipo: "nao_oficial",
      statusVerificacao: detail.idade !== null ? "confirmado" : "parcial",
    },
    {
      campo: "naturalidade_municipio",
      label: "Naturalidade",
      valor: detail.naturalidade,
      fonteNome: detail.historico.itens.some((item) => typeof item !== "string" && item.value === "Wikipedia")
        ? "Wikipedia"
        : inferPrimarySourceName(row),
      fonteUrl: inferPrimarySourceUrl(row),
      fonteTipo: detail.historico.itens.some((item) => typeof item !== "string" && item.value === "Wikipedia")
        ? "nao_oficial"
        : "oficial",
      statusVerificacao: detail.naturalidade ? "confirmado" : "parcial",
    },
    {
      campo: "naturalidade_estado",
      label: "Estado de naturalidade",
      valor: detail.estadoNascimento,
      fonteNome: detail.historico.itens.some((item) => typeof item !== "string" && item.value === "Wikipedia")
        ? "Wikipedia"
        : inferPrimarySourceName(row),
      fonteUrl: inferPrimarySourceUrl(row),
      fonteTipo: detail.historico.itens.some((item) => typeof item !== "string" && item.value === "Wikipedia")
        ? "nao_oficial"
        : "oficial",
      statusVerificacao: detail.estadoNascimento ? "confirmado" : "parcial",
    },
    {
      campo: "biografia_resumo",
      label: "Biografia resumo",
      valor: detail.sumarioIA,
      fonteNome: "TransBrasil",
      fonteUrl: null,
      fonteTipo: "nao_oficial",
      statusVerificacao: detail.sumarioIA ? "confirmado" : "parcial",
    },
    {
      campo: "ideologia_estimada",
      label: "Ideologia estimada",
      valor: detail.ideologiaEstimada.classificacao,
      fonteNome: "TransBrasil",
      fonteUrl: null,
      fonteTipo: "nao_oficial",
      statusVerificacao: detail.ideologiaEstimada.classificacao ? "parcial" : "nao_verificado",
    },
    {
      campo: "ideologia_metodologia",
      label: "Ideologia metodologia",
      valor: JSON.stringify(detail.ideologiaEstimada),
      fonteNome: "TransBrasil",
      fonteUrl: null,
      fonteTipo: "nao_oficial",
      statusVerificacao: "parcial",
    },
    {
      campo: "base_eleitoral_resumo",
      label: "Base eleitoral",
      valor: detail.baseEleitoral,
      fonteNome: inferPrimarySourceName(row),
      fonteUrl: inferPrimarySourceUrl(row),
      fonteTipo: row.source_house === "tse" ? "oficial" : "nao_oficial",
      statusVerificacao: detail.baseEleitoral ? "confirmado" : "parcial",
    },
    {
      campo: "carreira_politica_resumo",
      label: "Carreira política",
      valor: detail.carreiraPolitica,
      fonteNome: inferPrimarySourceName(row),
      fonteUrl: inferPrimarySourceUrl(row),
      fonteTipo: "oficial",
      statusVerificacao: detail.carreiraPolitica ? "confirmado" : "parcial",
    },
    {
      campo: "status_em_exercicio",
      label: "Status em exercício",
      valor: row.current_status,
      fonteNome: inferPrimarySourceName(row),
      fonteUrl: inferPrimarySourceUrl(row),
      fonteTipo: "oficial",
      statusVerificacao: row.current_status ? "confirmado" : "parcial",
    },
    {
      campo: "casa_legislativa_atual",
      label: "Casa legislativa atual",
      valor: row.source_house,
      fonteNome: inferPrimarySourceName(row),
      fonteUrl: inferPrimarySourceUrl(row),
      fonteTipo: "oficial",
      statusVerificacao: "confirmado",
    },
    {
      campo: "cargo_em_exercicio",
      label: "Cargo em exercício",
      valor: row.office_title,
      fonteNome: inferPrimarySourceName(row),
      fonteUrl: inferPrimarySourceUrl(row),
      fonteTipo: "oficial",
      statusVerificacao: "confirmado",
    },
    {
      campo: "situacao_candidatura",
      label: "Situação da candidatura",
      valor: detail.identificadoresPublicos.situacaoEleitoral,
      fonteNome: "Tribunal Superior Eleitoral",
      fonteUrl: "https://divulgacandcontas.tse.jus.br/",
      fonteTipo: "oficial",
      statusVerificacao: detail.identificadoresPublicos.situacaoEleitoral ? "confirmado" : "parcial",
    },
    {
      campo: "patrimonio_status_coleta",
      label: "Patrimônio status coleta",
      valor: detail.patrimonioDeclarado.status,
      fonteNome: "Tribunal Superior Eleitoral",
      fonteUrl: "https://divulgacandcontas.tse.jus.br/",
      fonteTipo: "oficial",
      statusVerificacao: "confirmado",
    },
    {
      campo: "receita_total",
      label: "Receita total declarada",
      valor: campaignFinanceMetrics.receitaTotal,
      fonteNome: "Tribunal Superior Eleitoral",
      fonteUrl: "https://divulgacandcontas.tse.jus.br/",
      fonteTipo: "oficial",
      statusVerificacao: campaignFinanceMetrics.receitaTotal !== null ? "confirmado" : "parcial",
    },
    {
      campo: "despesa_total",
      label: "Despesa total declarada",
      valor: campaignFinanceMetrics.despesaTotal,
      fonteNome: "Tribunal Superior Eleitoral",
      fonteUrl: "https://divulgacandcontas.tse.jus.br/",
      fonteTipo: "oficial",
      statusVerificacao: campaignFinanceMetrics.despesaTotal !== null ? "confirmado" : "parcial",
    },
    {
      campo: "quantidade_doadores",
      label: "Quantidade de doadores",
      valor: campaignFinanceMetrics.quantidadeDoadores,
      fonteNome: "Tribunal Superior Eleitoral",
      fonteUrl: "https://divulgacandcontas.tse.jus.br/",
      fonteTipo: "oficial",
      statusVerificacao: campaignFinanceMetrics.quantidadeDoadores !== null ? "confirmado" : "parcial",
    },
    {
      campo: "quantidade_fornecedores",
      label: "Quantidade de fornecedores",
      valor: campaignFinanceMetrics.quantidadeFornecedores,
      fonteNome: "Tribunal Superior Eleitoral",
      fonteUrl: "https://divulgacandcontas.tse.jus.br/",
      fonteTipo: "oficial",
      statusVerificacao: campaignFinanceMetrics.quantidadeFornecedores !== null ? "confirmado" : "parcial",
    },
    {
      campo: "status_prestacao_contas",
      label: "Status da prestação de contas",
      valor: detail.doacoesRecebidas.status,
      fonteNome: "Tribunal Superior Eleitoral",
      fonteUrl: "https://divulgacandcontas.tse.jus.br/",
      fonteTipo: "oficial",
      statusVerificacao: detail.doacoesRecebidas.status === "available" ? "confirmado" : "parcial",
    },
    {
      campo: "score_confiabilidade",
      label: "Score de confiabilidade",
      valor: detail.scoreDeRisco.score,
      fonteNome: "TransBrasil",
      fonteUrl: null,
      fonteTipo: "nao_oficial",
      statusVerificacao: "parcial",
    },
    {
      campo: "nivel_confiabilidade",
      label: "Nível de confiabilidade",
      valor: detail.scoreDeRisco.nivel,
      fonteNome: "TransBrasil",
      fonteUrl: null,
      fonteTipo: "nao_oficial",
      statusVerificacao: "parcial",
    },
    {
      campo: "justificativa_score",
      label: "Justificativa do score",
      valor: detail.scoreDeRisco.explicacao,
      fonteNome: "TransBrasil",
      fonteUrl: null,
      fonteTipo: "nao_oficial",
      statusVerificacao: "parcial",
    },
    {
      campo: "presenca_plenario_percentual",
      label: "Presença em plenário",
      valor: detail.presencaPlenario.resumo,
      fonteNome: inferPrimarySourceName(row),
      fonteUrl: inferPrimarySourceUrl(row),
      fonteTipo: "oficial",
      statusVerificacao: detail.presencaPlenario.status === "available" ? "confirmado" : "parcial",
    },
    {
      campo: "projetos_apresentados",
      label: "Projetos apresentados",
      valor: detail.cargosPoliticos.resumo,
      fonteNome: inferPrimarySourceName(row),
      fonteUrl: inferPrimarySourceUrl(row),
      fonteTipo: "oficial",
      statusVerificacao: detail.cargosPoliticos.status === "available" ? "parcial" : "nao_verificado",
    },
    {
      campo: "votacoes_participadas",
      label: "Votações participadas",
      valor: detail.votacoesEComportamento.resumo,
      fonteNome: inferPrimarySourceName(row),
      fonteUrl: inferPrimarySourceUrl(row),
      fonteTipo: "oficial",
      statusVerificacao: detail.votacoesEComportamento.status === "available" ? "confirmado" : "parcial",
    },
    {
      campo: "agendas_economicas_resumo",
      label: "Agendas econômicas",
      valor: detail.agendasEconomicas.resumo,
      fonteNome: inferPrimarySourceName(row),
      fonteUrl: inferPrimarySourceUrl(row),
      fonteTipo: "oficial",
      statusVerificacao: detail.agendasEconomicas.status === "available" ? "confirmado" : "parcial",
    },
    {
      campo: "status_verificacao",
      label: "Status de verificação",
      valor: row.detail_status,
      fonteNome: "TransBrasil",
      fonteUrl: null,
      fonteTipo: "nao_oficial",
      statusVerificacao: "confirmado",
    },
    {
      campo: "atualizado_em",
      label: "Atualizado em",
      valor: row.updated_at,
      fonteNome: "TransBrasil",
      fonteUrl: null,
      fonteTipo: "nao_oficial",
      statusVerificacao: "confirmado",
    },
    {
      campo: "tem_foto",
      label: "Tem foto",
      valor: Boolean(row.photo_url),
      fonteNome: "TransBrasil",
      fonteUrl: null,
      fonteTipo: "nao_oficial",
      statusVerificacao: "confirmado",
    },
    {
      campo: "tem_mandato_ativo",
      label: "Tem mandato ativo",
      valor: row.current_status?.toLowerCase().includes("exerc") ?? false,
      fonteNome: inferPrimarySourceName(row),
      fonteUrl: inferPrimarySourceUrl(row),
      fonteTipo: "oficial",
      statusVerificacao: "parcial",
    },
  ];

  return fields
    .filter((field) => field.valor !== null && field.valor !== "")
    .map((field) => ({
      ...field,
      valor: formatFieldValue(field.valor),
      coletadoEm: timestamp,
    }));
}

function buildDossierMeta(
  row: DbPoliticianRow,
  detail: PoliticianProfileDetail,
  fieldAttempts?: Record<string, PoliticianFieldAttempt[]>,
): PoliticianDossierMeta {
  const structuredFields = buildStructuredFields(row, detail);
  const filledKeys = new Set(structuredFields.map((item) => item.campo));
  const applicableFields = getApplicableDossierFields(row, detail);
  const applicableFilled = applicableFields.filter((field) => filledKeys.has(field));
  const completudePercentual =
    applicableFields.length > 0
      ? Math.round((applicableFilled.length / applicableFields.length) * 100)
      : 0;

  return {
    fontesObrigatorias: REQUIRED_SOURCE_CATALOG,
    camposObrigatorios: applicableFields,
    camposPreenchidos: applicableFilled.length,
    camposFaltantes: Math.max(applicableFields.length - applicableFilled.length, 0),
    completudePercentual,
    observacaoColeta:
      "A completude e calculada de forma contextual por tipo de perfil. Campos eleitorais, legislativos e executivos so entram na conta quando fazem sentido para esta entidade.",
    tentativasPorCampo: fieldAttempts,
  };
}

function attachDossierMetadata(
  row: DbPoliticianRow,
  detail: PoliticianProfileDetail,
  fieldAttempts?: Record<string, PoliticianFieldAttempt[]>,
) {
  const camposEstruturados = buildStructuredFields(row, detail);
  return {
    ...detail,
    camposEstruturados,
    dossieMeta: buildDossierMeta(row, {
      ...detail,
      camposEstruturados,
      dossieMeta: detail.dossieMeta,
    } as PoliticianProfileDetail, fieldAttempts),
  } as PoliticianProfileDetail;
}

function getApplicableDossierFields(row: DbPoliticianRow, detail: PoliticianProfileDetail) {
  const office = normalizeText(row.office_title);
  const currentStatus = normalizeText(row.current_status);
  const fields = new Set<string>(COMMON_DOSSIER_FIELDS);

  const isLegislativeProfile =
    row.source_house === "camara" ||
    row.source_house === "senado" ||
    office.includes("deputad") ||
    office.includes("senador");
  const isElectoralProfile =
    row.source_house === "tse" ||
    Boolean(detail.identificadoresPublicos.idNoTse) ||
    office.includes("prefeit") ||
    office.includes("governador") ||
    office.includes("presidente") ||
    office.includes("vice");
  const isExecutiveProfile =
    office.includes("presidente") ||
    office.includes("governador") ||
    office.includes("prefeit") ||
    office.includes("primeira dama") ||
    office.includes("vice");
  const isHistoricalPublicFigure =
    row.source_house === "seed" &&
    (currentStatus.includes("figura") ||
      currentStatus.includes("ex-presidente") ||
      currentStatus.includes("ex-governador") ||
      currentStatus.includes("ex-prefeito"));

  if (isLegislativeProfile) {
    for (const field of LEGISLATIVE_DOSSIER_FIELDS) {
      fields.add(field);
    }
  }

  if (isElectoralProfile) {
    for (const field of ELECTORAL_DOSSIER_FIELDS) {
      fields.add(field);
    }
  }

  if (isExecutiveProfile || isHistoricalPublicFigure) {
    for (const field of EXECUTIVE_DOSSIER_FIELDS) {
      fields.add(field);
    }
  }

  if (detail.ultimasNoticias.length > 0) {
    fields.add("noticia_id");
    fields.add("titulo");
    fields.add("veiculo");
    fields.add("url");
    fields.add("data_publicacao");
  }

  if (detail.redesSociais.length > 0) {
    fields.add("redes_verificadas");
  }

  return [...fields];
}

function persistStructuredFields(db: any, slug: string, fields: PoliticianStructuredField[]) {
  db.prepare("DELETE FROM politician_field_values WHERE politician_slug = ?").run(slug);
  const insert = db.prepare(
    `
      INSERT INTO politician_field_values (
        politician_slug,
        field_key,
        field_label,
        field_value_json,
        source_name,
        source_url,
        source_type,
        verification_status,
        collected_at,
        updated_at,
        value_hash
      ) VALUES (
        @politician_slug,
        @field_key,
        @field_label,
        @field_value_json,
        @source_name,
        @source_url,
        @source_type,
        @verification_status,
        @collected_at,
        @updated_at,
        @value_hash
      )
    `,
  );

  for (const field of fields) {
    insert.run({
      politician_slug: slug,
      field_key: field.campo,
      field_label: field.label,
      field_value_json: JSON.stringify(field.valor),
      source_name: field.fonteNome,
      source_url: field.fonteUrl,
      source_type: field.fonteTipo,
      verification_status: field.statusVerificacao,
      collected_at: field.coletadoEm,
      updated_at: field.coletadoEm,
      value_hash: stableHash(field.valor),
    });
  }
}

function extractWikidataString(entity: any, property: string) {
  const value = entity?.claims?.[property]?.[0]?.mainsnak?.datavalue?.value;
  return typeof value === "string" ? value : null;
}

function extractWikidataExternalId(entity: any, property: string, baseUrl: string) {
  const value = extractWikidataString(entity, property);
  return value ? `${baseUrl}${encodeURIComponent(value)}` : null;
}

function persistFieldAttempts(db: any, slug: string, attempts: PoliticianFieldAttempt[]) {
  db.prepare("DELETE FROM politician_field_attempts WHERE politician_slug = ?").run(slug);
  if (attempts.length === 0) {
    return;
  }

  const insert = db.prepare(
    `
      INSERT INTO politician_field_attempts (
        politician_slug,
        field_key,
        query_text,
        source_name,
        source_url,
        method,
        result_status,
        detail,
        confidence,
        collected_at
      ) VALUES (
        @politician_slug,
        @field_key,
        @query_text,
        @source_name,
        @source_url,
        @method,
        @result_status,
        @detail,
        @confidence,
        @collected_at
      )
    `,
  );

  for (const attempt of attempts) {
    insert.run({
      politician_slug: slug,
      field_key: attempt.campo,
      query_text: attempt.consulta,
      source_name: attempt.fonteNome,
      source_url: attempt.fonteUrl,
      method: attempt.metodo,
      result_status: attempt.resultado,
      detail: attempt.detalhe,
      confidence: attempt.confidence,
      collected_at: attempt.coletadoEm,
    });
  }
}

function loadPersistedFieldAttempts(slug: string) {
  const db = openDb();
  try {
    const rows = db.prepare(
      `
        SELECT
          field_key as campo,
          query_text as consulta,
          source_name as fonteNome,
          source_url as fonteUrl,
          method as metodo,
          result_status as resultado,
          detail as detalhe,
          confidence,
          collected_at as coletadoEm
        FROM politician_field_attempts
        WHERE politician_slug = ?
        ORDER BY field_key ASC, collected_at DESC
      `,
    ).all(slug) as PoliticianFieldAttempt[];

    return rows.reduce<Record<string, PoliticianFieldAttempt[]>>((accumulator, row) => {
      const entries = accumulator[row.campo] ?? [];
      entries.push(row);
      accumulator[row.campo] = entries;
      return accumulator;
    }, {});
  } finally {
    db.close();
  }
}

function createFieldAttemptLogger() {
  const attempts: PoliticianFieldAttempt[] = [];

  return {
    pushAttempt(attempt: Omit<PoliticianFieldAttempt, "coletadoEm">) {
      attempts.push({
        ...attempt,
        coletadoEm: nowIso(),
      });
    },
    getAttempts() {
      return [...attempts];
    },
  };
}

function groupFieldAttempts(attempts: PoliticianFieldAttempt[]) {
  return attempts.reduce<Record<string, PoliticianFieldAttempt[]>>((accumulator, attempt) => {
    const entries = accumulator[attempt.campo] ?? [];
    entries.push(attempt);
    accumulator[attempt.campo] = entries;
    return accumulator;
  }, {});
}

function indexNeedsRefresh() {
  const state = getSyncState("politicians:index");
  if (!state?.updated_at) {
    const db = openDb();
    const total = (db.prepare("SELECT COUNT(*) as total FROM politicians").get() as {
      total: number;
    }).total;
    db.close();

    if (total > 0) {
      saveSyncState("politicians:index", "seeded");
      return false;
    }

    return true;
  }
  const updatedAt = Date.parse(state.updated_at);
  if (!Number.isFinite(updatedAt)) return true;
  return Date.now() - updatedAt > POLITICIANS_REFRESH_MS;
}

function hasSeededPoliticiansData() {
  const db = openDb();
  const total = (db.prepare("SELECT COUNT(*) as total FROM politicians").get() as {
    total: number;
  }).total;
  db.close();
  return total > 0;
}

function ensurePoliticiansSearchIndex(db: any) {
  const politiciansCount = (db.prepare("SELECT COUNT(*) as total FROM politicians").get() as {
    total: number;
  }).total;
  const ftsCount = (db.prepare("SELECT COUNT(*) as total FROM politicians_fts").get() as {
    total: number;
  }).total;

  if (politiciansCount === ftsCount) {
    return;
  }

  db.prepare("DELETE FROM politicians_fts").run();
  db.prepare(
    `
      INSERT INTO politicians_fts (rowid, slug, display_name, full_name, office_title, party_acronym, state)
      SELECT
        id,
        slug,
        display_name,
        COALESCE(full_name, display_name),
        office_title,
        COALESCE(party_acronym, ''),
        COALESCE(state, '')
      FROM politicians
    `,
  ).run();
}

function buildListOfficePrioritySql(alias: string) {
  return `
    CASE
      WHEN lower(${alias}.office_title) = 'presidente' THEN 0
      WHEN lower(${alias}.office_title) = 'governador' THEN 1
      WHEN lower(${alias}.office_title) = 'senador' THEN 2
      WHEN lower(${alias}.office_title) = 'deputado federal' THEN 3
      WHEN lower(${alias}.office_title) = 'deputado estadual' THEN 4
      WHEN lower(${alias}.office_title) = 'prefeito' THEN 5
      WHEN lower(${alias}.office_title) = 'vereador' THEN 6
      ELSE 7
    END
  `;
}

const PREFERRED_POLITICIAN_SEARCH_TERMS: Record<string, string[]> = {
  bolsonaro: ["jair bolsonaro", "flavio bolsonaro", "carlos bolsonaro", "eduardo bolsonaro"],
  lula: ["luiz inacio lula da silva", "lula", "lula da fonte"],
  janja: ["rosangela lula da silva", "janja da silva", "janja", "rosangela da silva"],
  kim: ["kim kataguiri"],
  kataguiri: ["kim kataguiri"],
  renan: ["renan calheiros", "renan filho"],
  nikolas: ["nikolas ferreira"],
  zema: ["romeu zema"],
  tarcisio: ["tarcisio de freitas"],
  "tarcisio de freitas": ["tarcisio de freitas"],
  "joao azevedo": ["joao azevedo", "joao azevedo lins", "joao azevedo filhho"],
  "joao azevedo lins": ["joao azevedo", "joao azevedo lins"],
  "marcos rocha": ["coronel marcos rocha", "marcos jose rocha dos santos", "marcos rocha"],
  "coronel marcos rocha": ["coronel marcos rocha", "marcos jose rocha dos santos", "marcos rocha"],
  alckmin: ["geraldo alckmin"],
};

type SearchRankingSeed = {
  orderedNames: string[];
  normalizedNames: string[];
};

type NotablePublicFigureSeedItem = {
  id: string;
  displayName: string;
  fullName?: string | null;
  officeTitle: string;
  partyAcronym?: string | null;
  partyName?: string | null;
  currentStatus?: string | null;
  state?: string | null;
  region?: string | null;
  summary?: string | null;
  sourceUrl?: string | null;
};

let cachedSearchRankingSeed: SearchRankingSeed | null | undefined;
let cachedSearchAliasMap: Map<string, string[]> | undefined;
let cachedNotablePublicFigures: NotablePublicFigureSeedItem[] | undefined;
let cachedNotableAliasMap: Map<string, string[]> | undefined;
let notablePublicFiguresSeeded = false;

const SEARCH_ALIAS_STOPWORDS = new Set([
  "de",
  "da",
  "do",
  "das",
  "dos",
  "e",
  "junior",
  "filho",
  "neto",
  "dr",
  "dra",
  "professor",
  "professora",
  "delegado",
  "delegada",
  "cabo",
  "coronel",
  "tenente",
  "major",
  "capitao",
]);

function loadSearchRankingSeed() {
  if (cachedSearchRankingSeed !== undefined) {
    return cachedSearchRankingSeed;
  }

  try {
    const raw = fs.readFileSync(BELSAVE_RANKINGS_SEED_PATH, "utf8");
    const parsed = JSON.parse(raw) as {
      rankings?: {
        top_influentes?: Array<{ name?: string }>;
        top_transparentes?: Array<{ name?: string }>;
      };
    };
    const orderedNames: string[] = [];
    const seen = new Set<string>();

    for (const group of [
      parsed.rankings?.top_influentes ?? [],
      parsed.rankings?.top_transparentes ?? [],
    ]) {
      for (const item of group) {
        const normalizedName = normalizeText(item.name);
        if (!normalizedName || seen.has(normalizedName)) {
          continue;
        }
        seen.add(normalizedName);
        orderedNames.push(normalizedName);
      }
    }

    cachedSearchRankingSeed = {
      orderedNames,
      normalizedNames: orderedNames,
    };
  } catch (error) {
    console.error("Erro ao carregar seed de ranking BelSave:", error);
    cachedSearchRankingSeed = null;
  }

  return cachedSearchRankingSeed;
}

function loadNotablePublicFigureSeed() {
  if (cachedNotablePublicFigures !== undefined) {
    return cachedNotablePublicFigures;
  }

  try {
    const raw = fs.readFileSync(NOTABLE_PUBLIC_FIGURES_SEED_PATH, "utf8");
    const parsed = JSON.parse(raw) as NotablePublicFigureSeedItem[];
    cachedNotablePublicFigures = Array.isArray(parsed) ? parsed : [];
  } catch (error) {
    console.error("Erro ao carregar seed editorial de figuras publicas:", error);
    cachedNotablePublicFigures = [];
  }

  return cachedNotablePublicFigures;
}

function getRankedSearchTargets(search: string) {
  const normalizedSearch = normalizeText(search);
  if (normalizedSearch.length < 3) {
    return [];
  }

  const seed = loadSearchRankingSeed();
  if (!seed) {
    return [];
  }

  const exact: string[] = [];
  const tokenMatches: string[] = [];
  const prefixMatches: string[] = [];
  const containsMatches: string[] = [];

  for (const normalizedName of seed.normalizedNames) {
    if (normalizedName === normalizedSearch) {
      exact.push(normalizedName);
      continue;
    }

    const tokens = normalizedName.split(" ");
    if (tokens.includes(normalizedSearch)) {
      tokenMatches.push(normalizedName);
      continue;
    }

    if (normalizedSearch.length >= 4 && tokens.some((token) => token.startsWith(normalizedSearch))) {
      prefixMatches.push(normalizedName);
      continue;
    }

    if (normalizedSearch.length >= 5 && normalizedName.includes(normalizedSearch)) {
      containsMatches.push(normalizedName);
    }
  }

  return [...exact, ...tokenMatches, ...prefixMatches, ...containsMatches].slice(0, 8);
}

function buildRankedAliasMap() {
  if (cachedSearchAliasMap) {
    return cachedSearchAliasMap;
  }

  const seed = loadSearchRankingSeed();
  const aliasMap = new Map<string, string[]>();

  if (!seed) {
    cachedSearchAliasMap = aliasMap;
    return aliasMap;
  }

  const tokenFrequency = new Map<string, number>();
  for (const normalizedName of seed.normalizedNames) {
    const tokens = normalizedName
      .split(" ")
      .filter((token) => token.length >= 4 && !SEARCH_ALIAS_STOPWORDS.has(token));

    for (const token of new Set(tokens)) {
      tokenFrequency.set(token, (tokenFrequency.get(token) ?? 0) + 1);
    }
  }

  const addAlias = (alias: string, target: string) => {
    const normalizedAlias = normalizeText(alias);
    if (!normalizedAlias || normalizedAlias.length < 3) {
      return;
    }

    const current = aliasMap.get(normalizedAlias) ?? [];
    if (!current.includes(target)) {
      current.push(target);
      aliasMap.set(normalizedAlias, current.slice(0, 4));
    }
  };

  for (const normalizedName of seed.normalizedNames) {
    const tokens = normalizedName.split(" ").filter(Boolean);
    const significantTokens = tokens.filter(
      (token) => token.length >= 4 && !SEARCH_ALIAS_STOPWORDS.has(token),
    );

    addAlias(normalizedName, normalizedName);

    const firstToken = significantTokens[0];
    if (firstToken && tokenFrequency.get(firstToken) === 1) {
      addAlias(firstToken, normalizedName);
    }

    const lastToken = significantTokens[significantTokens.length - 1];
    if (lastToken && tokenFrequency.get(lastToken) === 1) {
      addAlias(lastToken, normalizedName);
    }

    if (significantTokens.length >= 2) {
      addAlias(`${significantTokens[0]} ${significantTokens[1]}`, normalizedName);
      addAlias(
        `${significantTokens[0]} ${significantTokens[significantTokens.length - 1]}`,
        normalizedName,
      );
    }
  }

  cachedSearchAliasMap = aliasMap;
  return aliasMap;
}

function buildNotableAliasMap() {
  if (cachedNotableAliasMap) {
    return cachedNotableAliasMap;
  }

  const aliasMap = new Map<string, string[]>();
  const items = loadNotablePublicFigureSeed();

  const addAlias = (alias: string, target: string) => {
    const normalizedAlias = normalizeText(alias);
    if (!normalizedAlias || normalizedAlias.length < 3) {
      return;
    }

    const current = aliasMap.get(normalizedAlias) ?? [];
    if (!current.includes(target)) {
      current.push(target);
      aliasMap.set(normalizedAlias, current.slice(0, 4));
    }
  };

  for (const item of items) {
    const primary = normalizeText(item.displayName);
    const secondary = normalizeText(item.fullName ?? item.displayName);

    addAlias(item.displayName, primary);
    addAlias(item.fullName ?? item.displayName, primary);

    const candidateNames = [primary, secondary];
    for (const candidateName of candidateNames) {
      const tokens = candidateName
        .split(" ")
        .filter((token) => token.length >= 4 && !SEARCH_ALIAS_STOPWORDS.has(token));
      if (tokens.length === 0) {
        continue;
      }

      addAlias(tokens[0], primary);
      addAlias(tokens[tokens.length - 1], primary);
      if (tokens.length >= 2) {
        addAlias(`${tokens[0]} ${tokens[tokens.length - 1]}`, primary);
        addAlias(`${tokens[0]} ${tokens[1]}`, primary);
      }
    }
  }

  cachedNotableAliasMap = aliasMap;
  return aliasMap;
}

function getPreferredSearchTargets(search: string) {
  const normalized = normalizeText(search);
  const explicitTargets = PREFERRED_POLITICIAN_SEARCH_TERMS[normalized] ?? [];
  const notableTargets = buildNotableAliasMap().get(normalized) ?? [];
  const aliasTargets = buildRankedAliasMap().get(normalized) ?? [];
  const rankedTargets = getRankedSearchTargets(search);
  return [...new Set([...explicitTargets, ...notableTargets, ...aliasTargets, ...rankedTargets])].slice(0, 4);
}

function seedNotablePublicFigures() {
  if (notablePublicFiguresSeeded) {
    return;
  }

  const items = loadNotablePublicFigureSeed();
  if (!Array.isArray(items) || items.length === 0) {
    return;
  }

  const db = openDb();
  ensureRequiredSourceCatalog(db);
  const timestamp = nowIso();

  const upsert = db.prepare(`
    INSERT INTO politicians (
      slug, source, external_id, source_house, display_name, full_name, office_title,
      party_acronym, party_name, state, region, electoral_state, photo_url, email, website,
      current_status, ideologia_estimada, ideology_basis, score_risco, nivel_risco, resumo,
      source_url, detail_status, detail_json, updated_at
    ) VALUES (
      @slug, 'seed-public-figures', @externalId, 'seed', @displayName, @fullName, @officeTitle,
      @partyAcronym, @partyName, @state, @region, @state, NULL, NULL, NULL,
      @currentStatus, NULL, 'seed-public-figures', 50, 'medio', @summary,
      @sourceUrl, 'seeded', NULL, @updatedAt
    )
    ON CONFLICT(source, external_id) DO UPDATE SET
      slug = excluded.slug,
      display_name = excluded.display_name,
      full_name = COALESCE(excluded.full_name, politicians.full_name),
      office_title = excluded.office_title,
      party_acronym = COALESCE(excluded.party_acronym, politicians.party_acronym),
      party_name = COALESCE(excluded.party_name, politicians.party_name),
      state = COALESCE(excluded.state, politicians.state),
      region = COALESCE(excluded.region, politicians.region),
      electoral_state = COALESCE(excluded.electoral_state, politicians.electoral_state),
      current_status = COALESCE(excluded.current_status, politicians.current_status),
      resumo = COALESCE(excluded.resumo, politicians.resumo),
      source_url = COALESCE(excluded.source_url, politicians.source_url),
      updated_at = excluded.updated_at
  `);

  const selectPersisted = db.prepare(`
    SELECT id, slug, display_name, full_name, office_title, party_acronym, state
    FROM politicians
    WHERE source = 'seed-public-figures' AND external_id = ?
  `);

  const upsertFts = db.prepare(`
    INSERT INTO politicians_fts (
      rowid, slug, display_name, full_name, office_title, party_acronym, state
    ) VALUES (?, ?, ?, ?, ?, ?, ?)
  `);

  const removeFts = db.prepare("DELETE FROM politicians_fts WHERE rowid = ?");

  const runBatch = db.transaction((batch: NotablePublicFigureSeedItem[]) => {
    for (const item of batch) {
      const displayName = item.displayName.trim();
      const externalId = `manual:${item.id}`;
      upsert.run({
        slug: slugify(`${displayName}-seed-${item.id}`),
        externalId,
        displayName,
        fullName: item.fullName ?? displayName,
        officeTitle: item.officeTitle,
        partyAcronym: item.partyAcronym ?? null,
        partyName: item.partyName ?? null,
        state: item.state ?? "BR",
        region: item.region ?? "Nacional",
        currentStatus: item.currentStatus ?? "Figura pública",
        summary:
          item.summary ??
          `${displayName} foi semeado manualmente para garantir presença na busca nacional.`,
        sourceUrl: item.sourceUrl ?? "https://www.gov.br/planalto/pt-br",
        updatedAt: timestamp,
      });

      const persisted = selectPersisted.get(externalId) as
        | {
            id: number;
            slug: string;
            display_name: string;
            full_name: string | null;
            office_title: string;
            party_acronym: string | null;
            state: string | null;
          }
        | undefined;

      if (!persisted) {
        continue;
      }

      removeFts.run(persisted.id);
      upsertFts.run(
        persisted.id,
        persisted.slug,
        persisted.display_name,
        persisted.full_name ?? persisted.display_name,
        persisted.office_title,
        persisted.party_acronym ?? "",
        persisted.state ?? "",
      );
    }
  });

  try {
    for (let index = 0; index < items.length; index += 50) {
      runBatch(items.slice(index, index + 50));
    }
    notablePublicFiguresSeeded = true;
  } finally {
    db.close();
  }
}

function upsertParty(
  source: string,
  externalId: string | null,
  acronym: string,
  name: string | null,
  sourceUrl: string | null,
) {
  const db = openDb();
  upsertPartyWithDb(db, source, externalId, acronym, name, sourceUrl);
  db.close();
}

function upsertPartyWithDb(
  db: any,
  source: string,
  externalId: string | null,
  acronym: string,
  name: string | null,
  sourceUrl: string | null,
) {
  const timestamp = nowIso();
  db.prepare(
    `
      INSERT OR IGNORE INTO parties (source, external_id, acronym, name, source_url, updated_at)
      VALUES (?, ?, ?, ?, ?, ?)
    `,
  ).run(source, externalId, acronym, name, sourceUrl, timestamp);
  db.prepare(
    `
      UPDATE parties
      SET
        external_id = COALESCE(external_id, ?),
        name = COALESCE(?, name),
        source_url = COALESCE(?, source_url),
      updated_at = ?
      WHERE source = ? AND acronym = ?
    `,
  ).run(externalId, name, sourceUrl, timestamp, source, acronym);
}

function upsertPoliticianIndex(record: {
  source: string;
  externalId: string;
  sourceHouse: string;
  displayName: string;
  fullName?: string | null;
  officeTitle: string;
  partyAcronym?: string | null;
  partyName?: string | null;
  state?: string | null;
  electoralState?: string | null;
  photoUrl?: string | null;
  email?: string | null;
  website?: string | null;
  currentStatus?: string | null;
  sourceUrl?: string | null;
  detailStatus?: string;
  detailJson?: string | null;
}) {
  const db = openDb();
  upsertPoliticianIndexWithDb(db, record);
  db.close();
}

function upsertPoliticianIndexWithDb(
  db: any,
  record: {
    source: string;
    externalId: string;
    sourceHouse: string;
    displayName: string;
    fullName?: string | null;
    officeTitle: string;
    partyAcronym?: string | null;
    partyName?: string | null;
    state?: string | null;
    electoralState?: string | null;
    photoUrl?: string | null;
    email?: string | null;
    website?: string | null;
    currentStatus?: string | null;
    sourceUrl?: string | null;
    detailStatus?: string;
    detailJson?: string | null;
  },
) {
  const slug = slugify(`${record.displayName}-${record.sourceHouse}-${record.externalId}`);
  const ideology = ideologyForParty(record.partyAcronym);
  const resumo = buildListSummary({
    officeTitle: record.officeTitle,
    party: record.partyAcronym ?? null,
    state: record.state ?? null,
    sourceHouse: record.sourceHouse,
  });
  const risk = computeSeedReliability({
    sourceHouse: record.sourceHouse,
    officeTitle: record.officeTitle,
    currentStatus: record.currentStatus,
    partyAcronym: record.partyAcronym ?? null,
    photoUrl: record.photoUrl ?? null,
    fullName: record.fullName ?? null,
    state: record.state ?? null,
  });

  db.prepare(
    `
      INSERT INTO politicians (
        slug, source, external_id, source_house, display_name, full_name, office_title,
        party_acronym, party_name, state, region, electoral_state, photo_url, email, website,
        current_status, ideologia_estimada, ideology_basis, score_risco, nivel_risco, resumo,
        source_url, detail_status, detail_json, updated_at
      ) VALUES (
        @slug, @source, @externalId, @sourceHouse, @displayName, @fullName, @officeTitle,
        @partyAcronym, @partyName, @state, @region, @electoralState, @photoUrl, @email, @website,
        @currentStatus, @ideologiaEstimada, @ideologyBasis, @scoreRisco, @nivelRisco, @resumo,
        @sourceUrl, @detailStatus, @detailJson, @updatedAt
      )
      ON CONFLICT(source, external_id) DO UPDATE SET
        slug = excluded.slug,
        source_house = excluded.source_house,
        display_name = excluded.display_name,
        full_name = COALESCE(excluded.full_name, politicians.full_name),
        office_title = excluded.office_title,
        party_acronym = COALESCE(excluded.party_acronym, politicians.party_acronym),
        party_name = COALESCE(excluded.party_name, politicians.party_name),
        state = COALESCE(excluded.state, politicians.state),
        region = COALESCE(excluded.region, politicians.region),
        electoral_state = COALESCE(excluded.electoral_state, politicians.electoral_state),
        photo_url = COALESCE(excluded.photo_url, politicians.photo_url),
        email = COALESCE(excluded.email, politicians.email),
        website = COALESCE(excluded.website, politicians.website),
        current_status = COALESCE(excluded.current_status, politicians.current_status),
        ideologia_estimada = excluded.ideologia_estimada,
        ideology_basis = excluded.ideology_basis,
        score_risco = excluded.score_risco,
        nivel_risco = excluded.nivel_risco,
        resumo = excluded.resumo,
        source_url = COALESCE(excluded.source_url, politicians.source_url),
        detail_status = CASE
          WHEN politicians.detail_status = 'complete' THEN politicians.detail_status
          ELSE excluded.detail_status
        END,
        detail_json = CASE
          WHEN politicians.detail_status = 'complete' THEN politicians.detail_json
          ELSE COALESCE(excluded.detail_json, politicians.detail_json)
        END,
        updated_at = excluded.updated_at
    `,
  ).run({
    slug,
    source: record.source,
    externalId: record.externalId,
    sourceHouse: record.sourceHouse,
    displayName: record.displayName,
    fullName: record.fullName ?? null,
    officeTitle: record.officeTitle,
    partyAcronym: record.partyAcronym ?? null,
    partyName: record.partyName ?? null,
    state: record.state ?? null,
    region: getRegion(record.state),
    electoralState: record.electoralState ?? null,
    photoUrl: record.photoUrl ?? null,
    email: record.email ?? null,
    website: record.website ?? null,
    currentStatus: record.currentStatus ?? null,
    ideologiaEstimada: ideology,
    ideologyBasis:
      "Estimativa preliminar baseada na filiação partidária atual. Integração com votações e discursos ainda não concluída.",
    scoreRisco: risk.score,
    nivelRisco: risk.nivel,
    resumo,
    sourceUrl: record.sourceUrl ?? null,
    detailStatus: record.detailStatus ?? "partial",
    detailJson: record.detailJson ?? null,
    updatedAt: nowIso(),
  });

  const persisted = db
    .prepare(
      `
        SELECT id, slug, display_name, full_name, office_title, party_acronym, state
        FROM politicians
        WHERE source = ? AND external_id = ?
      `,
    )
    .get(record.source, record.externalId) as
    | {
        id: number;
        slug: string;
        display_name: string;
        full_name: string | null;
        office_title: string;
        party_acronym: string | null;
        state: string | null;
      }
    | undefined;

  if (persisted) {
    db.prepare("DELETE FROM politicians_fts WHERE rowid = ?").run(persisted.id);
    db.prepare(
      `
        INSERT INTO politicians_fts (
          rowid,
          slug,
          display_name,
          full_name,
          office_title,
          party_acronym,
          state
        ) VALUES (?, ?, ?, ?, ?, ?, ?)
      `,
    ).run(
      persisted.id,
      persisted.slug,
      persisted.display_name,
      persisted.full_name ?? persisted.display_name,
      persisted.office_title,
      persisted.party_acronym ?? "",
      persisted.state ?? "",
    );
  }
}

async function syncCamaraIndex() {
  const deputies = await fetchAllDeputies();

  for (const deputy of deputies) {
    if (deputy.siglaPartido) {
      upsertParty(
        "camara",
        deputy.uriPartido?.split("/").pop() ?? null,
        deputy.siglaPartido,
        null,
        deputy.uriPartido ?? null,
      );
    }

    upsertPoliticianIndex({
      source: "camara",
      externalId: String(deputy.id),
      sourceHouse: "camara",
      displayName: deputy.nome,
      officeTitle: "Deputado Federal",
      partyAcronym: deputy.siglaPartido ?? null,
      state: deputy.siglaUf ?? null,
      electoralState: deputy.siglaUf ?? null,
      photoUrl: deputy.urlFoto ?? null,
      email: deputy.email ?? null,
      sourceUrl: deputy.uri ?? null,
      currentStatus: "Em exercício",
    });
  }
}

async function syncSenadoIndex() {
  const senators = await fetchCurrentSenators();

  for (const item of senators) {
    const ident = item?.IdentificacaoParlamentar ?? {};
    const mandato = item?.Mandato ?? {};

    if (ident.SiglaPartidoParlamentar) {
      upsertParty(
        "senado",
        ident.CodigoParlamentar ?? null,
        ident.SiglaPartidoParlamentar,
        null,
        ident.UrlPaginaParlamentar ?? null,
      );
    }

    upsertPoliticianIndex({
      source: "senado",
      externalId: String(ident.CodigoParlamentar),
      sourceHouse: "senado",
      displayName: ident.NomeParlamentar,
      fullName: ident.NomeCompletoParlamentar ?? null,
      officeTitle: "Senador",
      partyAcronym: ident.SiglaPartidoParlamentar ?? null,
      state: ident.UfParlamentar ?? mandato.UfParlamentar ?? null,
      electoralState: ident.UfParlamentar ?? mandato.UfParlamentar ?? null,
      photoUrl: ident.UrlFotoParlamentar ?? null,
      email: ident.EmailParlamentar ?? null,
      sourceUrl: ident.UrlPaginaParlamentar ?? null,
      currentStatus: "Em exercício",
    });
  }
}

async function syncTseCandidatesIndex() {
  const db = openDb();
  try {
    for (const year of TSE_CANDIDATE_YEARS) {
      const records = await loadTseCsvRecords(
        `consulta_cand_${year}_BRASIL.csv`,
        TSE_DATASETS.candidatos(year),
        `consulta_cand_${year}.zip`,
      );

      const runBatch = db.transaction((batch: Record<string, string>[]) => {
        for (const record of batch) {
          const partyAcronym = record.SG_PARTIDO || null;
          if (partyAcronym) {
            upsertPartyWithDb(
              db,
              `tse-${year}`,
              record.NR_PARTIDO ?? null,
              partyAcronym,
              record.NM_PARTIDO ?? null,
              null,
            );
          }

          upsertPoliticianIndexWithDb(db, {
            source: "tse",
            externalId: `${year}:${record.SQ_CANDIDATO}`,
            sourceHouse: "tse",
            displayName: record.NM_URNA_CANDIDATO || record.NM_CANDIDATO,
            fullName: record.NM_CANDIDATO || null,
            officeTitle: record.DS_CARGO || "Candidato",
            partyAcronym,
            partyName: record.NM_PARTIDO || null,
            state: record.SG_UF || null,
            electoralState: record.SG_UF || null,
            currentStatus: record.DS_SITUACAO_CANDIDATURA || record.DS_SIT_TOT_TURNO || null,
            sourceUrl: null,
            detailStatus: "seed",
            detailJson: JSON.stringify({
              year,
              candidate: record,
            }),
          });
        }
      });

      for (let index = 0; index < records.length; index += 500) {
        runBatch(records.slice(index, index + 500));
      }
    }
  } finally {
    db.close();
  }
}

export async function syncPoliticiansIndexIfNeeded(force = false) {
  const catalogDb = openDb();
  ensureRequiredSourceCatalog(catalogDb);
  catalogDb.close();
  seedNotablePublicFigures();

  if (!force && hasSeededPoliticiansData()) {
    const state = getSyncState("politicians:index");
    if (!state?.updated_at) {
      saveSyncState("politicians:index", "seeded");
    }
    return;
  }

  if (!force && !indexNeedsRefresh()) {
    return;
  }

  if (!globalThis.__transBrasilPoliticiansSyncPromise) {
    globalThis.__transBrasilPoliticiansSyncPromise = (async () => {
      const db = openDb();
      ensureRequiredSourceCatalog(db);
      db.close();
      await syncCamaraIndex();
      await syncSenadoIndex();
      await syncTseCandidatesIndex();
      saveSyncState("politicians:index", "ok");
    })().finally(() => {
      globalThis.__transBrasilPoliticiansSyncPromise = undefined;
    });
  }

  return globalThis.__transBrasilPoliticiansSyncPromise;
}

type DbPoliticianRow = {
  id: number;
  slug: string;
  display_name: string;
  office_title: string;
  party_acronym: string | null;
  party_name: string | null;
  state: string | null;
  region: string | null;
  source_house: string;
  photo_url: string | null;
  current_status: string | null;
  score_risco: number;
  nivel_risco: string;
  ideologia_estimada: string | null;
  resumo: string | null;
  full_name: string | null;
  email: string | null;
  website: string | null;
  source_url: string | null;
  updated_at: string;
  detail_json: string | null;
  social_profiles_json: string | null;
  latest_news_json: string | null;
  source: string;
  external_id: string;
  detail_status: string;
};

function mapListItem(row: DbPoliticianRow): PoliticianListItem {
  return {
    id: row.id,
    slug: row.slug,
    nome: row.display_name,
    cargo: row.office_title,
    partido: row.party_acronym,
    partidoNome: row.party_name,
    estado: row.state,
    regiao: row.region,
    casa:
      row.source_house === "camara"
        ? "Câmara dos Deputados"
        : row.source_house === "senado"
          ? "Senado Federal"
          : row.source_house === "seed"
            ? "Figura pública / seed"
            : "TSE / histórico eleitoral",
    fotoUrl: row.photo_url,
    statusAtual: row.current_status,
    scoreRisco: Math.round(row.score_risco ?? 0),
    nivelRisco: row.nivel_risco,
    ideologiaEstimada: row.ideologia_estimada ?? "não classificada",
    resumo: row.resumo ?? "",
  };
}

type ResolutionVariant = {
  term: string;
  strategy: "exata" | "alias" | "fuzzy";
  similarity: number;
};

type ResolutionCandidate = {
  row: DbPoliticianRow;
  score: number;
  strategy: "exata" | "alias" | "fuzzy" | "fonte_oficial" | "google" | "multifonte";
  matchedTerm: string;
  sourceUrls: string[];
};

function getOfficeSearchPriority(officeTitle: string | null | undefined) {
  const normalized = normalizeText(officeTitle);
  if (normalized.includes("presidente")) return 1;
  if (normalized.includes("primeira-dama")) return 2;
  if (normalized.includes("governador")) return 3;
  if (normalized.includes("vice-presidente")) return 4;
  if (normalized.includes("vice-governador")) return 5;
  if (normalized.includes("senador")) return 6;
  if (normalized.includes("deputado federal")) return 7;
  if (normalized.includes("prefeito")) return 8;
  if (normalized.includes("ministra") || normalized.includes("ministro")) return 9;
  if (normalized.includes("deputado")) return 10;
  if (normalized.includes("vereador")) return 11;
  return 12;
}

function getRowSourcePriority(row: DbPoliticianRow) {
  if (row.source_house === "seed") return 1;
  if (row.source_house === "camara") return 2;
  if (row.source_house === "senado") return 3;
  return 4;
}

function getAllAliasTargets() {
  const aliasMap = new Map<string, string[]>();

  const pushAliasTargets = (key: string, targets: string[]) => {
    const normalizedKey = normalizeText(key);
    if (!normalizedKey) return;
    const current = aliasMap.get(normalizedKey) ?? [];
    for (const target of targets) {
      const normalizedTarget = normalizeText(target);
      if (normalizedTarget && !current.includes(normalizedTarget)) {
        current.push(normalizedTarget);
      }
    }
    aliasMap.set(normalizedKey, current.slice(0, 6));
  };

  for (const [key, value] of Object.entries(PREFERRED_POLITICIAN_SEARCH_TERMS)) {
    pushAliasTargets(key, value);
  }

  for (const [key, value] of buildNotableAliasMap()) {
    pushAliasTargets(key, value);
  }

  for (const [key, value] of buildRankedAliasMap()) {
    pushAliasTargets(key, value);
  }

  return aliasMap;
}

function buildResolutionVariants(query: string) {
  const normalizedQuery = normalizeText(query);
  const variants = new Map<string, ResolutionVariant>();

  const addVariant = (
    term: string,
    strategy: ResolutionVariant["strategy"],
    similarity = 1,
  ) => {
    const normalizedTerm = normalizeText(term);
    if (!normalizedTerm || normalizedTerm.length < 2) {
      return;
    }

    const existing = variants.get(normalizedTerm);
    if (!existing || similarity > existing.similarity) {
      variants.set(normalizedTerm, {
        term: normalizedTerm,
        strategy,
        similarity,
      });
    }
  };

  addVariant(query, "exata", 1);
  addVariant(normalizedQuery, "exata", 1);

  const tokens = normalizedQuery.split(" ").filter(Boolean);
  if (tokens.length >= 2) {
    addVariant(`${tokens[0]} ${tokens[tokens.length - 1]}`, "alias", 0.95);
    addVariant(tokens.slice().reverse().join(" "), "alias", 0.88);
  }

  const aliasTargets = getAllAliasTargets();
  for (const target of getPreferredSearchTargets(query)) {
    addVariant(target, "alias", 0.96);
  }

  for (const [alias, targets] of aliasTargets) {
    if (alias === normalizedQuery) {
      for (const target of targets) {
        addVariant(target, "alias", 0.97);
      }
      continue;
    }

    if (
      normalizedQuery.length >= 4 &&
      (alias.includes(normalizedQuery) || normalizedQuery.includes(alias))
    ) {
      for (const target of targets) {
        addVariant(target, "alias", 0.9);
      }
      continue;
    }

    const similarity = similarityScore(alias, normalizedQuery);
    const minimum = normalizedQuery.length <= 4 ? 0.72 : 0.68;
    if (similarity >= minimum) {
      for (const target of targets) {
        addVariant(target, "fuzzy", similarity);
      }
    }
  }

  return [...variants.values()]
    .sort((left, right) => right.similarity - left.similarity)
    .slice(0, 8);
}

function fetchInternalResolutionRows(variants: ResolutionVariant[]) {
  if (variants.length === 0) {
    return [];
  }

  const db = openDb();
  try {
    const rows = new Map<string, DbPoliticianRow>();

    for (const variant of variants.slice(0, 3)) {
      const slugTerm = slugify(variant.term);
      const exactItems = db.prepare(
        `
          SELECT *
          FROM politicians
          WHERE
            lower(display_name) = @exact
            OR lower(COALESCE(full_name, '')) = @exact
            OR slug = @slug
            OR slug LIKE @slugPrefix
          ORDER BY
            CASE
              WHEN lower(display_name) = @exact THEN 0
              WHEN lower(COALESCE(full_name, '')) = @exact THEN 1
              WHEN slug = @slug THEN 2
              WHEN slug LIKE @slugPrefix THEN 3
              ELSE 4
            END,
            updated_at DESC
          LIMIT 12
        `,
      ).all({
        exact: variant.term,
        slug: slugTerm,
        slugPrefix: `${slugTerm}-%`,
      }) as DbPoliticianRow[];

      const expandedItems =
        exactItems.length === 0 && variant.term.length >= 5
          ? (db.prepare(
              `
                SELECT *
                FROM politicians
                WHERE
                  slug LIKE @slugContains
                  OR lower(display_name) LIKE @contains
                  OR lower(COALESCE(full_name, '')) LIKE @contains
                ORDER BY updated_at DESC
                LIMIT 8
              `,
            ).all({
              slugContains: `%${slugTerm}%`,
              contains: `%${variant.term}%`,
            }) as DbPoliticianRow[])
          : [];

      for (const item of [...exactItems, ...expandedItems]) {
        if (!rows.has(item.slug)) {
          rows.set(item.slug, item);
        }
      }
    }

    return [...rows.values()];
  } finally {
    db.close();
  }
}

function scoreResolutionCandidate(
  row: DbPoliticianRow,
  query: string,
  variants: ResolutionVariant[],
) {
  const normalizedQuery = normalizeText(query);
  const normalizedDisplay = normalizeText(row.display_name);
  const normalizedFull = normalizeText(row.full_name ?? row.display_name);
  const rowAliases = new Set<string>([
    normalizedDisplay,
    normalizedFull,
    slugify(row.display_name).replace(/-/g, " "),
    slugify(row.full_name ?? row.display_name).replace(/-/g, " "),
  ]);

  let bestVariant: ResolutionVariant | null = null;
  let bestNameScore = 0;

  for (const variant of variants) {
    const exactMatch =
      normalizedDisplay === variant.term ||
      normalizedFull === variant.term ||
      slugify(variant.term) === slugify(row.display_name) ||
      slugify(variant.term) === slugify(row.full_name ?? row.display_name);

    const containsMatch =
      normalizedDisplay.includes(variant.term) ||
      normalizedFull.includes(variant.term) ||
      variant.term.includes(normalizedDisplay) ||
      variant.term.includes(normalizedFull);

    const fuzzyMatch = Math.max(
      similarityScore(normalizedDisplay, variant.term),
      similarityScore(normalizedFull, variant.term),
    );

    const score =
      (exactMatch ? 1 : containsMatch ? 0.84 : fuzzyMatch) * 0.78 +
      variant.similarity * 0.22;

    if (score > bestNameScore) {
      bestNameScore = score;
      bestVariant = variant;
    }
  }

  const officeBonus = Math.max(0, 0.14 - getOfficeSearchPriority(row.office_title) * 0.01);
  const sourceBonus = row.source_house === "seed" ? 0.08 : row.source_house === "camara" || row.source_house === "senado" ? 0.05 : 0.03;
  const statusBonus =
    normalizeText(row.current_status).includes("em exercicio") ||
    normalizeText(row.current_status).includes("ex-presidente") ||
    normalizeText(row.current_status).includes("figura publica")
      ? 0.03
      : 0;
  const preferredTargets = getPreferredSearchTargets(query).map((item) => normalizeText(item));
  const matchesPreferredTarget = preferredTargets.some(
    (target) =>
      target === normalizedDisplay ||
      target === normalizedFull ||
      slugify(target) === slugify(row.display_name) ||
      slugify(target) === slugify(row.full_name ?? row.display_name),
  );
  const editorialBonus = matchesPreferredTarget ? 0.18 : 0;

  const totalScore = bestNameScore + officeBonus + sourceBonus + statusBonus + editorialBonus;
  const strategy = bestVariant?.strategy ?? "fuzzy";

  return {
    score: totalScore,
    strategy,
    matchedTerm: bestVariant?.term ?? normalizedQuery,
    aliases: [...rowAliases],
  };
}

function collectAliasesForCandidate(row: DbPoliticianRow) {
  const normalizedTargetNames = new Set([
    normalizeText(row.display_name),
    normalizeText(row.full_name ?? row.display_name),
  ]);
  const aliases = new Set<string>([row.display_name, row.full_name ?? row.display_name]);

  const aliasMaps = [getAllAliasTargets()];
  for (const aliasMap of aliasMaps) {
    for (const [alias, targets] of aliasMap) {
      if (targets.some((target) => normalizedTargetNames.has(normalizeText(target)))) {
        aliases.add(alias);
      }
    }
  }

  return [...aliases].filter(Boolean).slice(0, 10);
}

async function withTimeout<T>(promise: Promise<T>, timeoutMs: number, fallback: T): Promise<T> {
  let timeoutHandle: ReturnType<typeof setTimeout> | undefined;
  try {
    return await Promise.race([
      promise,
      new Promise<T>((resolve) => {
        timeoutHandle = setTimeout(() => resolve(fallback), timeoutMs);
      }),
    ]);
  } finally {
    if (timeoutHandle) {
      clearTimeout(timeoutHandle);
    }
  }
}

async function buildExternalResolutionContext(query: string, candidate: DbPoliticianRow | null) {
  const referenceName = candidate?.full_name ?? candidate?.display_name ?? query;
  const officeTitle = candidate?.office_title ?? "";
  const state = candidate?.state ?? null;

  const [wikiContext, googleNews] = await Promise.all([
    withTimeout(fetchWikipediaContext(referenceName), 2500, null),
    withTimeout(fetchGoogleNews(referenceName, officeTitle, state), 2500, [] as PoliticianNewsItem[]),
  ]);
  const wikidataEntity = wikiContext?.wikibaseItem
    ? await withTimeout(fetchWikidataEntity(wikiContext.wikibaseItem), 2000, null)
    : null;

  const sources = new Set<string>();
  if (candidate?.source_url) {
    sources.add(candidate.source_url);
  }
  if (wikiContext?.pageUrl) {
    sources.add(wikiContext.pageUrl);
  }
  if (googleNews.length > 0) {
    sources.add(googleNews[0].link);
  }

  const officialWebsite =
    wikidataEntity?.claims?.P856?.[0]?.mainsnak?.datavalue?.value ?? null;
  if (typeof officialWebsite === "string" && officialWebsite) {
    sources.add(officialWebsite);
  }

  return {
    wikiContext,
    googleNews,
    officialWebsite: typeof officialWebsite === "string" ? officialWebsite : null,
    sources: [...sources],
  };
}

function buildResolutionResponseFromCandidate(
  query: string,
  candidate: ResolutionCandidate | null,
  externalContext: Awaited<ReturnType<typeof buildExternalResolutionContext>> | null,
): PoliticianEntityResolutionResponse {
  if (!candidate) {
    return {
      query_original: query,
      nome_encontrado: null,
      aliases: [],
      cargo: null,
      fonte_principal: externalContext?.officialWebsite ?? externalContext?.wikiContext?.pageUrl ?? null,
      fontes_secundarias: externalContext?.sources ?? [],
      confidence: 0,
      metodo:
        externalContext?.officialWebsite || externalContext?.wikiContext?.pageUrl
          ? "fonte_oficial"
          : "google",
      slug: null,
    };
  }

  const aliases = collectAliasesForCandidate(candidate.row);
  const secondarySources = new Set<string>(candidate.sourceUrls);
  if (externalContext?.wikiContext?.pageUrl) {
    secondarySources.add(externalContext.wikiContext.pageUrl);
  }
  if (externalContext?.officialWebsite) {
    secondarySources.add(externalContext.officialWebsite);
  }
  for (const source of externalContext?.googleNews.map((item) => item.link) ?? []) {
    secondarySources.add(source);
  }

  let method: PoliticianEntityResolutionResponse["metodo"] = "alias";
  if (candidate.strategy === "exata") {
    method = secondarySources.size > candidate.sourceUrls.length ? "multifonte" : "exata";
  } else if (externalContext?.officialWebsite || externalContext?.wikiContext?.pageUrl) {
    method = candidate.strategy === "alias" || candidate.strategy === "fuzzy" ? "multifonte" : "fonte_oficial";
  } else if ((externalContext?.googleNews.length ?? 0) > 0) {
    method = "google";
  }

  return {
    query_original: query,
    nome_encontrado: candidate.row.display_name,
    aliases,
    cargo: candidate.row.office_title,
    fonte_principal:
      candidate.row.source_url ??
      externalContext?.officialWebsite ??
      externalContext?.wikiContext?.pageUrl ??
      null,
    fontes_secundarias: [...secondarySources].filter(Boolean).slice(0, 8),
    confidence: Number(Math.max(0, Math.min(0.99, candidate.score)).toFixed(2)),
    metodo: method,
    slug: candidate.row.slug,
  };
}

export async function listPoliticians(filters: PoliticianListFilters) {
  const cacheKey = buildPoliticianListCacheKey(filters);
  const totalCacheKey = buildPoliticianListTotalCacheKey(filters);
  const cached = getCachedPoliticianList(cacheKey);
  if (cached) {
    return cached;
  }

  const db = openDb();
  ensurePoliticiansSearchIndex(db);
  const conditions: string[] = [];
  const params: Record<string, unknown> = {};
  const page = Math.max(1, filters.page ?? 1);
  const pageSize = Math.min(100, Math.max(12, filters.pageSize ?? 24));
  const searchText = filters.search?.trim() ?? "";
  const hasSearch = searchText.length > 0;
  const fromClause = hasSearch
    ? "FROM politicians p JOIN politicians_fts ON politicians_fts.rowid = p.id"
    : "FROM politicians p";

  if (hasSearch) {
    const normalizedSearch = normalizeText(searchText);
    const preferredTargets = getPreferredSearchTargets(searchText);
    const searchTokens = normalizedSearch
      .split(" ")
      .filter((token) => token.length >= 2);
    const ftsQuery =
      searchTokens.length > 0
        ? searchTokens.map((token) => `${token}*`).join(" AND ")
        : `${normalizedSearch}*`;

    conditions.push(
      "politicians_fts MATCH @ftsQuery",
    );
    params.ftsQuery = ftsQuery;
    params.searchExact = searchText.toLowerCase();
    params.searchPrefix = `${searchText.toLowerCase()}%`;
    params.searchContains = `%${searchText.toLowerCase()}%`;
    params.preferredTarget1 = preferredTargets[0] ?? null;
    params.preferredTarget2 = preferredTargets[1] ?? null;
    params.preferredTarget3 = preferredTargets[2] ?? null;
    params.preferredTarget4 = preferredTargets[3] ?? null;
    params.preferredSlug1 = preferredTargets[0] ? slugify(preferredTargets[0]) : null;
    params.preferredSlug2 = preferredTargets[1] ? slugify(preferredTargets[1]) : null;
    params.preferredSlug3 = preferredTargets[2] ? slugify(preferredTargets[2]) : null;
    params.preferredSlug4 = preferredTargets[3] ? slugify(preferredTargets[3]) : null;
  }
  if (filters.party) {
    conditions.push("p.party_acronym = @party");
    params.party = filters.party;
  }
  if (filters.state) {
    conditions.push("p.state = @state");
    params.state = filters.state;
  }
  if (filters.house) {
    conditions.push("p.source_house = @house");
    params.house = filters.house;
  }
  if (filters.activeOnly) {
    conditions.push("p.current_status = @currentStatus");
    params.currentStatus = "Em exercício";
  }

  const whereClause = conditions.length > 0 ? `WHERE ${conditions.join(" AND ")}` : "";
  const orderClause = hasSearch
    ? `
      ORDER BY
        CASE
          WHEN @preferredTarget1 IS NOT NULL AND p.source_house = 'seed' AND lower(p.display_name) = @preferredTarget1 THEN -9.8
          WHEN @preferredTarget1 IS NOT NULL AND p.source_house = 'seed' AND lower(COALESCE(p.full_name, '')) = @preferredTarget1 THEN -9.7
          WHEN @preferredSlug1 IS NOT NULL AND (p.slug = @preferredSlug1 OR p.slug LIKE @preferredSlug1 || '-%') THEN -9
          WHEN @preferredTarget1 IS NOT NULL AND lower(p.display_name) = @preferredTarget1 THEN -8
          WHEN @preferredTarget1 IS NOT NULL AND lower(COALESCE(p.full_name, '')) = @preferredTarget1 THEN -7
          WHEN @preferredTarget1 IS NOT NULL AND lower(p.display_name) LIKE '%' || @preferredTarget1 || '%' THEN -6
          WHEN @preferredTarget1 IS NOT NULL AND lower(COALESCE(p.full_name, '')) LIKE '%' || @preferredTarget1 || '%' THEN -5
          WHEN @preferredTarget2 IS NOT NULL AND p.source_house = 'seed' AND lower(p.display_name) = @preferredTarget2 THEN -4.7
          WHEN @preferredTarget2 IS NOT NULL AND p.source_house = 'seed' AND lower(COALESCE(p.full_name, '')) = @preferredTarget2 THEN -4.6
          WHEN @preferredSlug2 IS NOT NULL AND (p.slug = @preferredSlug2 OR p.slug LIKE @preferredSlug2 || '-%') THEN -4.5
          WHEN @preferredTarget2 IS NOT NULL AND lower(p.display_name) = @preferredTarget2 THEN -4
          WHEN @preferredTarget2 IS NOT NULL AND lower(COALESCE(p.full_name, '')) = @preferredTarget2 THEN -3
          WHEN @preferredTarget2 IS NOT NULL AND lower(p.display_name) LIKE '%' || @preferredTarget2 || '%' THEN -2
          WHEN @preferredTarget2 IS NOT NULL AND lower(COALESCE(p.full_name, '')) LIKE '%' || @preferredTarget2 || '%' THEN -1
          WHEN @preferredTarget3 IS NOT NULL AND p.source_house = 'seed' AND lower(p.display_name) = @preferredTarget3 THEN -0.95
          WHEN @preferredSlug3 IS NOT NULL AND (p.slug = @preferredSlug3 OR p.slug LIKE @preferredSlug3 || '-%') THEN -0.9
          WHEN @preferredTarget3 IS NOT NULL AND lower(p.display_name) = @preferredTarget3 THEN -0.8
          WHEN @preferredTarget3 IS NOT NULL AND lower(COALESCE(p.full_name, '')) = @preferredTarget3 THEN -0.7
          WHEN @preferredTarget3 IS NOT NULL AND lower(p.display_name) LIKE '%' || @preferredTarget3 || '%' THEN -0.6
          WHEN @preferredTarget3 IS NOT NULL AND lower(COALESCE(p.full_name, '')) LIKE '%' || @preferredTarget3 || '%' THEN -0.5
          WHEN @preferredTarget4 IS NOT NULL AND p.source_house = 'seed' AND lower(p.display_name) = @preferredTarget4 THEN -0.48
          WHEN @preferredSlug4 IS NOT NULL AND (p.slug = @preferredSlug4 OR p.slug LIKE @preferredSlug4 || '-%') THEN -0.45
          WHEN @preferredTarget4 IS NOT NULL AND lower(p.display_name) = @preferredTarget4 THEN -0.4
          WHEN @preferredTarget4 IS NOT NULL AND lower(COALESCE(p.full_name, '')) = @preferredTarget4 THEN -0.3
          WHEN @preferredTarget4 IS NOT NULL AND lower(p.display_name) LIKE '%' || @preferredTarget4 || '%' THEN -0.2
          WHEN @preferredTarget4 IS NOT NULL AND lower(COALESCE(p.full_name, '')) LIKE '%' || @preferredTarget4 || '%' THEN -0.1
          WHEN @preferredTarget1 IS NOT NULL AND p.source_house IN ('camara', 'senado') THEN -0.05
          WHEN lower(p.display_name) = @searchExact THEN 0
          WHEN lower(COALESCE(p.full_name, '')) = @searchExact THEN 1
          WHEN lower(p.display_name) LIKE @searchPrefix THEN 2
          WHEN lower(COALESCE(p.full_name, '')) LIKE @searchPrefix THEN 3
          WHEN lower(p.display_name) LIKE @searchContains THEN 4
          WHEN lower(COALESCE(p.full_name, '')) LIKE @searchContains THEN 5
          ELSE 6
        END,
        ${buildListOfficePrioritySql("p")},
        bm25(politicians_fts),
        p.display_name ASC
    `
    : "ORDER BY p.display_name ASC";
  const cachedTotal = getCachedPoliticianListTotal(totalCacheKey);
  const total =
    cachedTotal ??
    ((db.prepare(`SELECT COUNT(*) as total ${fromClause} ${whereClause}`).get(params) as {
      total: number;
    }).total ?? 0);
  if (cachedTotal === undefined) {
    setCachedPoliticianListTotal(totalCacheKey, total);
  }
  const rows = db
    .prepare(
      `SELECT p.* ${fromClause} ${whereClause} ${orderClause} LIMIT @limit OFFSET @offset`,
    )
    .all({
      ...params,
      limit: pageSize,
      offset: (page - 1) * pageSize,
    }) as DbPoliticianRow[];
  db.close();

  const result = {
    items: rows.map(mapListItem),
    meta: {
      page,
      pageSize,
      total,
      totalPages: Math.max(1, Math.ceil(total / pageSize)),
    },
  };

  setCachedPoliticianList(cacheKey, result);
  return result;
}

export async function getPoliticianEntityResolution(
  query: string,
): Promise<PoliticianEntityResolutionResponse> {
  const normalizedQuery = normalizeText(query);
  const cached = politicianResolverCache.get(normalizedQuery);
  if (cached && cached.expiresAt > Date.now()) {
    return cached.value;
  }

  if (!normalizedQuery) {
    return {
      query_original: query,
      nome_encontrado: null,
      aliases: [],
      cargo: null,
      fonte_principal: null,
      fontes_secundarias: [],
      confidence: 0,
      metodo: "google",
      slug: null,
    };
  }

  await syncPoliticiansIndexIfNeeded();

  const variants = buildResolutionVariants(query);
  const rows = fetchInternalResolutionRows(variants);
  const scoredCandidates: ResolutionCandidate[] = rows
    .map((row) => {
      const scored = scoreResolutionCandidate(row, query, variants);
      return {
        row,
        score:
          scored.score -
          getOfficeSearchPriority(row.office_title) * 0.002 -
          getRowSourcePriority(row) * 0.001,
        strategy: scored.strategy,
        matchedTerm: scored.matchedTerm,
        sourceUrls: row.source_url ? [row.source_url] : [],
      };
    })
    .sort((left, right) => right.score - left.score)
    .slice(0, 5);

  const bestCandidate = scoredCandidates[0] ?? null;
  const shouldUseExternal =
    !bestCandidate || bestCandidate.score < 0.88;
  const externalContext = shouldUseExternal
    ? await buildExternalResolutionContext(query, bestCandidate?.row ?? null)
    : null;

  let finalCandidate = bestCandidate;
  if (
    finalCandidate &&
    externalContext &&
    (externalContext.wikiContext?.title || externalContext.officialWebsite || externalContext.googleNews.length > 0)
  ) {
    finalCandidate = {
      ...finalCandidate,
      score: Math.min(
        0.99,
        finalCandidate.score +
          (externalContext.officialWebsite ? 0.06 : 0) +
          (externalContext.wikiContext?.pageUrl ? 0.04 : 0) +
          (externalContext.googleNews.length > 0 ? 0.03 : 0),
      ),
      strategy:
        externalContext.officialWebsite || externalContext.wikiContext?.pageUrl
          ? "multifonte"
          : finalCandidate.strategy,
      sourceUrls: [
        ...new Set([
          ...finalCandidate.sourceUrls,
          ...(externalContext.officialWebsite ? [externalContext.officialWebsite] : []),
          ...(externalContext.wikiContext?.pageUrl ? [externalContext.wikiContext.pageUrl] : []),
        ]),
      ],
    };
  }

  const response = buildResolutionResponseFromCandidate(query, finalCandidate, externalContext);
  politicianResolverCache.set(normalizedQuery, {
    expiresAt: Date.now() + POLITICIAN_RESOLVER_CACHE_MS,
    value: response,
  });
  return response;
}

async function fetchDeputyExpensesData(id: string) {
  const currentYear = new Date().getFullYear();
  const expenses: any[] = [];
  let page = 1;

  while (page <= 5) {
    const response = await axios.get(`${CAMARA_API}/deputados/${id}/despesas`, {
      params: { ano: currentYear, itens: 100, pagina: page },
      timeout: 20000,
    });
    const batch = response.data?.dados ?? [];
    expenses.push(...batch);
    const hasNext = (response.data?.links ?? []).some((link: any) => link.rel === "next");
    if (!hasNext || batch.length === 0) {
      break;
    }
    page += 1;
  }

  const total = expenses.reduce((sum, item) => sum + Number(item.valorLiquido ?? 0), 0);
  const grouped = new Map<string, number>();
  for (const item of expenses) {
    const key = item.tipoDespesa ?? "Outra despesa";
    grouped.set(key, (grouped.get(key) ?? 0) + Number(item.valorLiquido ?? 0));
  }

  const topCategories = [...grouped.entries()]
    .sort((a, b) => b[1] - a[1])
    .slice(0, 5)
    .map(([label, value]) => ({
      label,
      value: formatMoney(value),
    }));

  const details = expenses
    .sort(
      (left, right) =>
        Date.parse(right.dataDocumento ?? "") - Date.parse(left.dataDocumento ?? ""),
    )
    .map((expense) => ({
      label: expense.tipoDespesa ?? "Despesa",
      value: formatMoney(Number(expense.valorLiquido ?? 0)),
      descricao: `${expense.nomeFornecedor ?? "Fornecedor não informado"} • documento ${expense.numDocumento ?? "s/n"} • ${expense.dataDocumento ? new Date(expense.dataDocumento).toLocaleDateString("pt-BR") : "data não informada"}`,
      url: expense.urlDocumento ?? null,
    }));

  return {
    total,
    topCategories,
    count: expenses.length,
    details,
  };
}

async function fetchDeputyRecentEvents(id: string) {
  const response = await axios.get(`${CAMARA_API}/deputados/${id}/eventos`, {
    params: {
      itens: 12,
      ordem: "DESC",
      ordenarPor: "dataHoraInicio",
    },
    timeout: 20000,
  });
  return response.data?.dados ?? [];
}

async function fetchDeputyBodies(id: string) {
  const response = await axios.get(`${CAMARA_API}/deputados/${id}/orgaos`, {
    params: {
      itens: 20,
      ordem: "DESC",
      ordenarPor: "dataInicio",
    },
    timeout: 20000,
  });
  return response.data?.dados ?? [];
}

function buildDeputyPresenceSection(events: any[]) {
  if (events.length === 0) {
    return searchedButEmptySection("Presença em plenário", "Câmara dos Deputados");
  }

  return section(
    "available",
    `A Câmara registrou ${events.length} sessão(ões) ou evento(s) recentes vinculados ao parlamentar nesta leitura. Os horários abaixo ajudam a entender a presença recente em plenário e comissões.`,
    events.slice(0, 6).map((event) => {
      const start = formatDateTime(event.dataHoraInicio) ?? "horário não informado";
      const end = formatDateTime(event.dataHoraFim);
      return `${start}${end ? ` até ${end}` : ""} - ${event.descricaoTipo}: ${event.descricao}`;
    }),
  );
}

function buildDeputyEconomicAgendaSection(bodies: any[], events: any[]) {
  const agendaItems = [
    ...bodies
      .filter((body) =>
        economicAgendaMatches(`${body.siglaOrgao} ${body.nomeOrgao} ${body.nomePublicacao}`),
      )
      .slice(0, 5)
      .map((body) => `${body.siglaOrgao}: ${body.nomePublicacao ?? body.nomeOrgao} (${body.titulo})`),
    ...events
      .filter((event) => economicAgendaMatches(`${event.descricaoTipo} ${event.descricao}`))
      .slice(0, 3)
      .map((event) => `${formatDateTime(event.dataHoraInicio) ?? "data não informada"} - ${event.descricao}`),
  ];

  if (agendaItems.length === 0) {
    return searchedButEmptySection("Agendas econômicas", "Câmara dos Deputados");
  }

  return section(
    "available",
    "A agenda econômica foi estimada a partir de comissões, frentes e sessões recentes associadas ao parlamentar em bases legislativas oficiais.",
    agendaItems,
  );
}

function buildDeputyPrivilegesSection(
  deputyData: any,
  deputyId: string,
  expensesData:
    | {
        total: number;
        topCategories: Array<{ label: string; value: string }>;
        count: number;
        details: Array<{
          label: string;
          value: string;
          descricao: string;
          url: string | null;
        }>;
      }
    | null,
) {
  const gabinete = deputyData?.ultimoStatus?.gabinete ?? {};
  const currentYear = new Date().getFullYear();
  const officeLocation = [gabinete.predio, gabinete.sala].filter(Boolean).join(" ");
  const items: PoliticianSection["itens"] = [];

  items.push({
    label: "Salario bruto mensal do cargo",
    value: "R$ 46.366,19",
    descricao:
      "Subsidio mensal do deputado federal publicado pela Camara dos Deputados. Beneficios e reembolsos aparecem em campos separados.",
    url: CAMARA_SALARY_URL,
  });

  if (officeLocation || gabinete.andar) {
    items.push({
      label: "Gabinete oficial",
      value: officeLocation || "Local nao informado",
      descricao: gabinete.andar ? `Andar ${gabinete.andar}.` : "Estrutura fisica publicada pela Camara.",
    });
  }

  if (gabinete.telefone) {
    items.push({
      label: "Telefone parlamentar",
      value: gabinete.telefone,
      descricao: "Contato oficial do gabinete parlamentar.",
    });
  }

  if (gabinete.email) {
    items.push({
      label: "Email parlamentar",
      value: gabinete.email,
      descricao: "Canal institucional publicado na ficha oficial.",
      url: `mailto:${gabinete.email}`,
    });
  }

  if (expensesData) {
    items.push({
      label: "Cota parlamentar no ano corrente",
      value: formatMoney(expensesData.total),
      descricao: `${expensesData.count} despesa(s) oficiais identificadas na base aberta da Camara em ${currentYear}.`,
      url: `${CAMARA_API}/deputados/${deputyId}/despesas?ano=${currentYear}&itens=100`,
    });

    for (const category of expensesData.topCategories.slice(0, 4)) {
      items.push({
        label: `Rubrica relevante: ${category.label}`,
        value: category.value,
        descricao:
          "Categoria de gasto ligada a deslocamento, gabinete, divulgacao, estrutura ou apoio operacional do mandato.",
        url: `${CAMARA_API}/deputados/${deputyId}/despesas?ano=${currentYear}&itens=100`,
      });
    }
  }

  if (items.length === 0) {
    return searchedButEmptySection(
      "Privilegios e regalias politicas",
      [
        "Camara dos Deputados",
        "Portal de Transparencia da Camara",
      ],
    );
  }

  return section(
    expensesData ? "available" : "partial",
    expensesData
      ? "A secao abaixo separa estrutura de gabinete e beneficios institucionais oficiais do exercicio parlamentar."
      : "Foi localizada a estrutura oficial de gabinete, mas sem consolidacao automatica das verbas nesta leitura.",
    items,
  );
}

function buildSenatorPrivilegesSection(
  identificacao: any,
  dadosBasicos: any,
  comissoes: any[],
  votacoes: any[],
) {
  const items: PoliticianSection["itens"] = [];
  const parliamentaryAddress = dadosBasicos?.EnderecoParlamentar ?? null;
  const parliamentaryEmail = identificacao?.EmailParlamentar ?? null;
  const parliamentaryPhone =
    dadosBasicos?.TelefoneParlamentar ?? dadosBasicos?.TelefoneGabinete ?? null;

  items.push({
    label: "Salario bruto mensal do cargo",
    value: "R$ 46.366,19",
    descricao:
      "Subsidio mensal do senador publicado pelo Senado Federal. Auxilios, reembolsos e estrutura institucional aparecem em itens separados.",
    url: SENADO_SALARY_URL,
  });

  if (parliamentaryAddress) {
    items.push({
      label: "Endereco parlamentar",
      value: parliamentaryAddress,
      descricao: "Estrutura oficial de gabinete publicada pelo Senado Federal.",
    });
  }

  if (parliamentaryEmail) {
    items.push({
      label: "Email parlamentar",
      value: parliamentaryEmail,
      descricao: "Canal institucional publicado na ficha oficial do Senado.",
      url: `mailto:${parliamentaryEmail}`,
    });
  }

  if (parliamentaryPhone) {
    items.push({
      label: "Telefone do gabinete",
      value: parliamentaryPhone,
      descricao: "Contato oficial do gabinete parlamentar.",
    });
  }

  if (comissoes.length > 0) {
    items.push({
      label: "Participacao em comissoes",
      value: String(comissoes.length),
      descricao: "Participacoes institucionais oficiais encontradas na base aberta do Senado.",
    });
  }

  if (votacoes.length > 0) {
    items.push({
      label: "Atividade recente em sessoes",
      value: String(votacoes.length),
      descricao: "Votacoes nominais recentes localizadas na base oficial do Senado.",
    });
  }

  if (items.length === 0) {
    return searchedButEmptySection(
      "Privilegios e regalias politicas",
      [
        "Senado Federal",
        "Dados abertos do Senado",
      ],
    );
  }

  return section(
    "partial",
    "A ficha do Senado ja mostra estrutura institucional do gabinete e atividade parlamentar, mas a integracao detalhada de auxilios e reembolsos ainda precisa de mais fontes oficiais.",
    items,
  );
}

async function buildDeputyDetail(row: DbPoliticianRow): Promise<PoliticianProfileDetail> {
  const [detailResponse, news, tseCandidate, events, bodies] = await Promise.all([
    axios.get(`${CAMARA_API}/deputados/${row.external_id}`, { timeout: 20000 }),
    fetchGoogleNews(row.display_name, row.office_title, row.state),
    lookupTseCandidate(row),
    fetchDeputyRecentEvents(row.external_id).catch(() => []),
    fetchDeputyBodies(row.external_id).catch(() => []),
  ]);

  const dados = detailResponse.data?.dados ?? {};
  const tseAssets = await lookupTseAssets(row, tseCandidate?.SQ_CANDIDATO).catch(() => []);
  const tseCampaignFinance = await lookupTseCampaignFinanceByYear(
    2022,
    tseCandidate?.SG_UF ?? row.state,
    tseCandidate?.SQ_CANDIDATO,
  ).catch(() => ({
    receitas: [],
    doadoresOriginarios: [],
    despesasContratadas: [],
    despesasPagas: [],
  }));
  const pncpSections = await buildPncpSectionsForPolitician(
    row.display_name,
    row.state,
    tseCampaignFinance,
  ).catch(() => ({
    contratosPublicos: searchedButEmptySection("Contratos públicos ligados ao político", [
      "PNCP",
      "TSE DivulgaCandContas",
      "Compras.gov.br",
      "Transferegov",
    ]),
    licitacoes: searchedButEmptySection("Licitacoes ligadas ao politico", [
      "PNCP",
      "Compras.gov.br",
      "Portal da Transparencia",
    ]),
  }));
  const sociais: PoliticianSocialProfile[] = safeArray<string>(dados.redeSocial).map((url) => ({
    label: url.replace(/^https?:\/\//, "").split("/")[0],
    url,
  }));

  let despesasResumo = notIntegratedSection("Uso de verba pública");
  let privilegiosERegalias = searchedButEmptySection(
    "Privilegios e regalias politicas",
    [
      "Camara dos Deputados",
      "Portal de Transparencia da Camara",
    ],
  );
  try {
    const despesas = await fetchDeputyExpensesData(row.external_id);
    despesasResumo = section(
      "available",
      `Foram localizadas ${despesas.count} despesas públicas da cota parlamentar no ano corrente, somando R$ ${despesas.total.toLocaleString("pt-BR", { minimumFractionDigits: 2, maximumFractionDigits: 2 })}.`,
      [...despesas.topCategories, ...despesas.details],
    );
    privilegiosERegalias = buildDeputyPrivilegesSection(dados, row.external_id, despesas);
  } catch (_error) {
    despesasResumo = section(
      "partial",
      "A base de cota parlamentar da Câmara existe e pode ser consultada, mas a consolidação automática falhou nesta leitura.",
      [],
    );
    privilegiosERegalias = buildDeputyPrivilegesSection(dados, row.external_id, null);
  }

  const mandates: PoliticianMandate[] = [
    {
      titulo: "Deputado Federal",
      casa: "Câmara dos Deputados",
      estado: dados.ultimoStatus?.siglaUf ?? row.state,
      inicio: dados.ultimoStatus?.data ?? null,
      fim: null,
      status: dados.ultimoStatus?.situacao ?? "Em exercício",
    },
  ];

  const presenceSection = buildDeputyPresenceSection(events);
  const economicAgendaSection = buildDeputyEconomicAgendaSection(bodies, events);
  const patrimonioSection = summarizeTsePatrimony(tseAssets);
  const companiesSection = summarizeCompaniesFromAssets(tseAssets);
  const newsSignals = analyzeNewsSignals(news);
  const trabalhoSection = section(
    tseCandidate?.DS_OCUPACAO || dados.escolaridade ? "available" : "partial",
    tseCandidate?.DS_OCUPACAO
      ? "O histórico de trabalho foi estimado a partir da ocupação declarada ao TSE e dos dados pessoais públicos da Câmara."
      : "Não foi localizada ocupação declarada ao TSE nesta leitura; restaram apenas os dados acadêmicos públicos da Câmara.",
    [
      ...(tseCandidate?.DS_OCUPACAO ? [`Ocupação declarada ao TSE: ${tseCandidate.DS_OCUPACAO}`] : []),
      ...(dados.escolaridade ? [`Escolaridade pública na Câmara: ${dados.escolaridade}`] : []),
    ],
  );
  const desempenhoEleitoralSection = tseCandidate
    ? section(
        "available",
        "Desempenho eleitoral resumido a partir da ficha oficial de candidatura do TSE.",
        [
          `Cargo em 2022: ${tseCandidate.DS_CARGO}`,
          `Número de candidatura: ${tseCandidate.NR_CANDIDATO}`,
        `Situação da candidatura: ${normalizeElectoralStatus(tseCandidate.DS_SITUACAO_CANDIDATURA)}`,
        `Resultado no turno: ${normalizeElectoralStatus(tseCandidate.DS_SIT_TOT_TURNO)}`,
        ],
      )
    : searchedButEmptySection("Desempenho eleitoral", [
        "TSE Dados Abertos",
        "TSE DivulgaCandContas",
      ]);
  const votingSection = section(
    events.length > 0 ? "partial" : "partial",
    events.length > 0
      ? "A Câmara expõe com clareza as sessões recentes associadas ao deputado, mas o voto nominal individual nem sempre vem preenchido nas respostas públicas consultadas nesta leitura."
      : "Não foi possível consolidar a atividade recente de votação do deputado nesta consulta.",
    events.slice(0, 5).map((event) => {
      const orgaos = safeArray<any>(event.orgaos)
        .map((orgao) => orgao.sigla)
        .filter(Boolean)
        .join(", ");
      return `${formatDateTime(event.dataHoraInicio) ?? "data não informada"} - ${event.descricaoTipo}${orgaos ? ` (${orgaos})` : ""}`;
    }),
  );
  const currentStatus = dados.ultimoStatus?.situacao ?? row.current_status;
  const risk = computeRiskScore({
    sourceHouse: "camara",
    negativeNewsCount: newsSignals.negativeCount,
    corroboratedNewsCount: newsSignals.corroboratedNegativeCount,
    hasSensitivePublicSpending: sectionHasSensitiveSpendingSignals(despesasResumo),
    currentStatus,
    hasTseHistory: Boolean(tseCandidate),
    hasProcesses: false,
    hasSuspiciousSignals: false,
    hasInvestigations: false,
  });

  return {
    idade: calculateAge(dados.dataNascimento),
    dataNascimento: tseCandidate?.DT_NASCIMENTO ?? dados.dataNascimento ?? null,
    estadoNascimento: tseCandidate?.SG_UF_NASCIMENTO ?? dados.ufNascimento ?? null,
    naturalidade: dados.municipioNascimento ?? null,
    cpf: normalizeCpf(dados.cpf) ?? normalizeCpf(tseCandidate?.NR_CPF_CANDIDATO),
    identificadoresPublicos: {
      idNoTse: tseCandidate?.SQ_CANDIDATO ?? null,
      numeroCandidatura: tseCandidate?.NR_CANDIDATO ?? null,
      situacaoEleitoral:
        normalizeElectoralStatus(
          tseCandidate?.DS_SITUACAO_CANDIDATURA ??
            dados.ultimoStatus?.condicaoEleitoral ??
            "Nao integrada",
        ),
      referenciasSituacao: ["Regular", "Inelegível", "Cassado (histórico)"],
      idPublico: String(dados.id ?? row.external_id),
    },
    mandatos: mandates,
    carreiraPolitica:
      "Carreira política consolidada com Câmara dos Deputados e TSE. Nesta leitura já entram mandato atual, atividade recente em plenário, filiação atual e histórico eleitoral básico.",
    sumarioIA: buildAiSummary({
      name: row.display_name,
      officeTitle: row.office_title,
      party: row.party_acronym,
      state: row.state,
      birthCity: dados.municipioNascimento ?? null,
      mandates,
    }),
    patrimonioDeclarado: patrimonioSection,
    historico: section(
      "partial",
      "Histórico resumido com base no status atual da Câmara e na ficha de candidatura encontrada no TSE.",
      [
        `Situação atual: ${currentStatus ?? "não informada"}`,
          `Condição eleitoral: ${normalizeElectoralStatus(dados.ultimoStatus?.condicaoEleitoral)}`,
        `Escolaridade declarada: ${dados.escolaridade ?? "não informada"}`,
        ...(tseCandidate?.DS_SIT_TOT_TURNO
          ? [`Resultado eleitoral mais recente encontrado: ${tseCandidate.DS_SIT_TOT_TURNO}`]
          : []),
      ],
    ),
    empresasLigadas: companiesSection,
    doacoesRecebidas: summarizeCampaignFinance(2022, tseCampaignFinance),
    familiaresLigados: searchedButEmptySection("Familiares ligados ao político", [
      "Camara dos Deputados",
      "TSE Dados Abertos",
      "TSE DivulgaCandContas",
    ]),
    contratosPublicos: pncpSections.contratosPublicos,
    licitacoes: pncpSections.licitacoes,
    movimentacoesSuspeitas: searchedButEmptySection("Movimentações financeiras suspeitas", [
      "CNJ DataJud",
      "STF Corte Aberta",
      "STJ Dados Abertos",
      "CNMP",
      "Diarios Oficiais",
    ]),
    votacoesEComportamento: votingSection,
    historicoProcessosEInvestigacoes: searchedButEmptySection(
      "Histórico de processos e investigações",
      [
        "CNJ DataJud",
        "STF Corte Aberta",
        "STJ Dados Abertos",
        "CNMP",
        "Diarios Oficiais",
      ],
    ),
    processos: searchedButEmptySection("Processos", [
      "CNJ DataJud",
      "STF Corte Aberta",
      "STJ Dados Abertos",
    ]),
    usoDeVerbaPublica: despesasResumo,
    privilegiosERegalias,
    presencaPlenario: presenceSection,
    deteccaoProxyEmpresaFachada: searchedButEmptySection(
      "Detecção proxy de empresa de fachada",
      [
        "Receita Federal / dados societarios publicos",
        "TSE DivulgaCandContas",
        "PNCP",
        "Compras.gov.br",
      ],
    ),
    analiseNoticiasEscandalos: buildNewsAnalysisSection(news, [
      {
        label: "Camara dos Deputados",
        url: row.source_url,
        descricao: "Ficha parlamentar oficial usada como documento primario.",
      },
      {
        label: "Tribunal Superior Eleitoral",
        url: tseCandidate ? TSE_DATASETS.candidatos(2022) : null,
        descricao: tseCandidate
          ? "Registro eleitoral oficial usado para cruzamento de identidade e historico."
          : null,
      },
    ]),
    scoreDeRisco: {
      score: risk.score,
      nivel: risk.nivel,
      explicacao: risk.explicacao,
    },
    ideologiaEstimada: {
      classificacao: ideologyForParty(row.party_acronym),
      baseadoEmPartido: row.party_acronym
        ? `Estimativa preliminar baseada no partido ${row.party_acronym}.`
        : "Partido não informado.",
      baseadoEmVotacoes:
        votingSection.itens.length > 0
          ? "Leitura preliminar baseada na presença em sessões deliberativas recentes da Câmara."
          : "Sem base suficiente nesta leitura.",
      baseadoEmDiscursos: "A Câmara não retornou discursos recentes estruturados para este parlamentar na consulta atual.",
    },
    cargosPoliticos: section(
      bodies.length > 0 ? "available" : "partial",
      bodies.length > 0
        ? "Mandato atual e participações em órgãos/comissões identificados na Câmara."
        : "A Câmara confirmou o mandato atual, mas não retornou órgãos recentes nesta leitura.",
      [
        ...mandates.map((mandate) => `${mandate.titulo} - ${mandate.casa}`),
        ...bodies.slice(0, 6).map((body) => `${body.siglaOrgao}: ${body.nomePublicacao ?? body.nomeOrgao} (${body.titulo})`),
      ],
    ),
    historicoDeTrabalho: trabalhoSection,
    filiacao: section(
      row.party_acronym || tseCandidate?.SG_PARTIDO ? "available" : "partial",
      row.party_acronym || tseCandidate?.SG_PARTIDO
        ? "Filiação partidária atual identificada e cruzada com o TSE quando possível."
        : "Filiação partidária atual não foi identificada.",
      [
        ...(row.party_acronym
          ? [`Atual: ${row.party_acronym}${row.party_name ? ` - ${row.party_name}` : ""}`]
          : []),
        ...(tseCandidate?.SG_PARTIDO ? [`Partido na candidatura encontrada: ${tseCandidate.SG_PARTIDO}`] : []),
      ],
    ),
    estado: row.state,
    regiao: row.region,
    baseEleitoral: row.state
      ? `Base eleitoral principal associada ao estado ${row.state}.`
      : "Base eleitoral não inferida.",
    desempenhoEleitoral: desempenhoEleitoralSection,
    agendasEconomicas: economicAgendaSection,
    redesSociais: sociais,
    ultimasNoticias: news,
  };
}

function normalizeSenadoDate(value: string | null | undefined) {
  return value ?? null;
}

async function fetchSenateService<T = any>(url: string | null | undefined) {
  if (!url) return null;
  const response = await axios.get<T>(url, { timeout: 20000 });
  return response.data;
}

function findSenateServiceUrl(servicos: any[], nomeServico: string) {
  return servicos.find((servico) => servico.NomeServico === nomeServico)?.UrlServico ?? null;
}

function computeRiskFromDetail(
  detail: PoliticianProfileDetail,
  context: {
    sourceHouse: string;
    currentStatus: string | null | undefined;
    negativeNewsCount: number;
  },
) {
  const publicSpendingItems = countMeaningfulSectionItems(detail.usoDeVerbaPublica);
  const privilegesItems = countMeaningfulSectionItems(detail.privilegiosERegalias);
  const processItems =
    countCorroboratedSectionItems(detail.processos) +
    countCorroboratedSectionItems(detail.historicoProcessosEInvestigacoes);
  const contractsItems =
    countCorroboratedSectionItems(detail.contratosPublicos) +
    countCorroboratedSectionItems(detail.licitacoes);
  const suspiciousItems =
    countCorroboratedSectionItems(detail.movimentacoesSuspeitas) +
    countCorroboratedSectionItems(detail.deteccaoProxyEmpresaFachada);
  const newsSignals = analyzeNewsSignals(detail.ultimasNoticias);
  const tseSignals = detail.identificadoresPublicos.idNoTse ? 1 : 0;
  const investigationItems = countCorroboratedSectionItems(detail.historicoProcessosEInvestigacoes);

  return computeRiskScore({
    sourceHouse: context.sourceHouse,
    negativeNewsCount: Math.max(context.negativeNewsCount, newsSignals.negativeCount),
    corroboratedNewsCount: newsSignals.corroboratedNegativeCount,
    hasSensitivePublicSpending:
      sectionHasSensitiveSpendingSignals(detail.usoDeVerbaPublica) ||
      sectionHasSensitiveSpendingSignals(detail.privilegiosERegalias) ||
      (detail.usoDeVerbaPublica.status === "available" && publicSpendingItems > 0 && privilegesItems > 0),
    currentStatus: context.currentStatus,
    hasTseHistory: Boolean(tseSignals),
    hasProcesses: processItems > 0 || contractsItems > 4,
    hasSuspiciousSignals: suspiciousItems > 0 || contractsItems > 0,
    hasInvestigations: investigationItems > 0,
  });
}

async function buildSenatorDetail(row: DbPoliticianRow): Promise<PoliticianProfileDetail> {
  const [detailResponse, news, tseCandidate] = await Promise.all([
    axios.get(`${SENADO_API}/senador/${row.external_id}.json`, { timeout: 20000 }),
    fetchGoogleNews(row.display_name, row.office_title, row.state),
    lookupTseCandidate(row),
  ]);

  const parlamentar = detailResponse.data?.DetalheParlamentar?.Parlamentar ?? {};
  const identificacao = parlamentar.IdentificacaoParlamentar ?? {};
  const dadosBasicos = parlamentar.DadosBasicosParlamentar ?? {};
  const servicos = safeArray<any>(parlamentar.OutrasInformacoes?.Servico);
  const [
    filiacoesData,
    cargosData,
    mandatosData,
    votacoesData,
    discursosData,
    autoriasData,
    comissoesData,
  ] = await Promise.all([
    fetchSenateService(findSenateServiceUrl(servicos, "FiliacaoParlamentar")).catch(() => null),
    fetchSenateService(findSenateServiceUrl(servicos, "CargoParlamentar")).catch(() => null),
    fetchSenateService(findSenateServiceUrl(servicos, "MandatoParlamentar")).catch(() => null),
    fetchSenateService(findSenateServiceUrl(servicos, "VotacaoParlamentar")).catch(() => null),
    fetchSenateService(findSenateServiceUrl(servicos, "DiscursosParlamentar")).catch(() => null),
    fetchSenateService(findSenateServiceUrl(servicos, "MateriasAutoriaParlamentar")).catch(() => null),
    fetchSenateService(findSenateServiceUrl(servicos, "MembroComissaoParlamentar")).catch(() => null),
  ]);
  const tseAssets = await lookupTseAssets(row, tseCandidate?.SQ_CANDIDATO).catch(() => []);
  const tseCampaignFinance = await lookupTseCampaignFinanceByYear(
    2022,
    tseCandidate?.SG_UF ?? row.state,
    tseCandidate?.SQ_CANDIDATO,
  ).catch(() => ({
    receitas: [],
    doadoresOriginarios: [],
    despesasContratadas: [],
    despesasPagas: [],
  }));
  const pncpSections = await buildPncpSectionsForPolitician(
    row.display_name,
    row.state,
    tseCampaignFinance,
  ).catch(() => ({
    contratosPublicos: searchedButEmptySection("Contratos públicos ligados ao político", [
      "PNCP",
      "TSE DivulgaCandContas",
      "Compras.gov.br",
      "Transferegov",
    ]),
    licitacoes: searchedButEmptySection("Licitacoes ligadas ao politico", [
      "PNCP",
      "Compras.gov.br",
      "Portal da Transparencia",
    ]),
  }));

  const filiacoes = safeArray<any>(filiacoesData?.FiliacaoParlamentar?.Parlamentar?.Filiacoes?.Filiacao);
  const cargos = safeArray<any>(cargosData?.CargoParlamentar?.Parlamentar?.Cargos?.Cargo);
  const mandatosSenado = safeArray<any>(
    mandatosData?.MandatoParlamentar?.Parlamentar?.Mandatos?.Mandato,
  );
  const votacoes = safeArray<any>(
    votacoesData?.VotacaoParlamentar?.Parlamentar?.Votacoes?.Votacao,
  );
  const discursos = safeArray<any>(
    discursosData?.DiscursosParlamentar?.Parlamentar?.Pronunciamentos?.Pronunciamento,
  );
  const autorias = safeArray<any>(
    autoriasData?.MateriasAutoriaParlamentar?.Parlamentar?.Autorias?.Autoria,
  );
  const comissoes = safeArray<any>(
    comissoesData?.MembroComissaoParlamentar?.Parlamentar?.MembroComissoes?.Comissao,
  );

  const mandates: PoliticianMandate[] =
    mandatosSenado.length > 0
      ? mandatosSenado.map((mandato) => ({
          titulo: "Senador",
          casa: "Senado Federal",
          estado: mandato.UfParlamentar ?? identificacao.UfParlamentar ?? row.state,
          inicio: mandato.PrimeiraLegislaturaDoMandato?.DataInicio ?? null,
          fim: mandato.SegundaLegislaturaDoMandato?.DataFim ?? mandato.PrimeiraLegislaturaDoMandato?.DataFim ?? null,
          status: mandato.DescricaoParticipacao ?? "Mandato identificado",
        }))
      : [
          {
            titulo: "Senador",
            casa: "Senado Federal",
            estado: identificacao.UfParlamentar ?? row.state,
            inicio: null,
            fim: null,
            status: "Em exercício",
          },
        ];

  const patrimonioSection = summarizeTsePatrimony(tseAssets);
  const companiesSection = summarizeCompaniesFromAssets(tseAssets);
  const votingSection = votacoes.length > 0
    ? section(
        "available",
        `O Senado retornou ${votacoes.length} votação(ões) nominais recentes com posição individual do parlamentar nesta consulta.`,
        votacoes.slice(0, 6).map((votacao) => {
          const sessao = votacao.SessaoPlenaria ?? {};
          const materia = votacao.Materia ?? {};
          return `${sessao.DataSessao ?? "data não informada"} ${sessao.HoraInicioSessao ?? ""} - ${materia.DescricaoIdentificacao ?? materia.IdentificacaoProcesso ?? "Matéria"}: ${votacao.DescricaoVoto ?? votacao.VotoParlamentar ?? votacao.SiglaVoto ?? "voto não informado"}`.trim();
        }),
      )
      : searchedButEmptySection("Votações e comportamento político", [
          "Senado Federal",
          "Dados abertos do Senado",
        ]);
  const presenceSection =
    votacoes.length > 0 || discursos.length > 0
      ? section(
          "available",
          "A presença em plenário foi estimada a partir de votações nominais e discursos recentes publicados pelo Senado.",
          [
            ...votacoes.slice(0, 4).map((votacao) => {
              const sessao = votacao.SessaoPlenaria ?? {};
              return `${sessao.DataSessao ?? "data não informada"} ${sessao.HoraInicioSessao ?? ""} - votação em sessão ${sessao.NumeroSessao ?? ""}`.trim();
            }),
            ...discursos.slice(0, 2).map((discurso) => `${discurso.DataPronunciamento ?? "data não informada"} - discurso: ${discurso.TextoResumo ?? "sem resumo"}`),
          ],
        )
      : searchedButEmptySection("Presença em plenário", [
          "Senado Federal",
          "Dados abertos do Senado",
        ]);
  const economicAgendaItems = [
    ...autorias
      .filter((autoria) => economicAgendaMatches(autoria?.Materia?.Ementa))
      .slice(0, 4)
      .map((autoria) => `${autoria.Materia.DescricaoIdentificacao}: ${autoria.Materia.Ementa}`),
    ...cargos
      .filter((cargo) =>
        economicAgendaMatches(
          `${cargo.IdentificacaoComissao?.SiglaComissao} ${cargo.IdentificacaoComissao?.NomeComissao}`,
        ),
      )
      .slice(0, 3)
      .map(
        (cargo) =>
          `${cargo.IdentificacaoComissao?.SiglaComissao}: ${cargo.IdentificacaoComissao?.NomeComissao} (${cargo.DescricaoCargo})`,
      ),
  ];
  const economicAgendaSection =
    economicAgendaItems.length > 0
      ? section(
          "available",
          "A agenda econômica foi estimada com base em matérias, cargos e comissões do Senado associados a temas econômicos.",
          economicAgendaItems,
        )
    : searchedButEmptySection("Agendas econômicas", [
        "Senado Federal",
        "Dados abertos do Senado",
      ]);
  const newsSignals = analyzeNewsSignals(news);
  const privilegiosERegalias = buildSenatorPrivilegesSection(
    identificacao,
    dadosBasicos,
    comissoes,
    votacoes,
  );
  const trabalhoSection = section(
    tseCandidate?.DS_OCUPACAO ? "available" : "partial",
    tseCandidate?.DS_OCUPACAO
      ? "O histórico de trabalho foi estimado pela ocupação declarada ao TSE."
      : "Não foi encontrada ocupação estruturada nesta leitura.",
    tseCandidate?.DS_OCUPACAO ? [`Ocupação declarada ao TSE: ${tseCandidate.DS_OCUPACAO}`] : [],
  );
  const desempenhoEleitoralSection = tseCandidate
    ? section(
        "available",
        "Desempenho eleitoral resumido a partir da ficha oficial de candidatura do TSE.",
        [
          `Cargo em 2022: ${tseCandidate.DS_CARGO}`,
          `Número de candidatura: ${tseCandidate.NR_CANDIDATO}`,
          `Situação da candidatura: ${normalizeElectoralStatus(tseCandidate.DS_SITUACAO_CANDIDATURA)}`,
          `Resultado no turno: ${normalizeElectoralStatus(tseCandidate.DS_SIT_TOT_TURNO)}`,
        ],
      )
    : searchedButEmptySection("Desempenho eleitoral", [
        "TSE Dados Abertos",
        "TSE DivulgaCandContas",
      ]);
  const risk = computeRiskScore({
    sourceHouse: "senado",
    negativeNewsCount: newsSignals.negativeCount,
    corroboratedNewsCount: newsSignals.corroboratedNegativeCount,
    hasSensitivePublicSpending: false,
    currentStatus: row.current_status,
    hasTseHistory: Boolean(tseCandidate),
    hasProcesses: false,
    hasSuspiciousSignals: false,
    hasInvestigations: false,
  });

  return {
    idade: calculateAge(dadosBasicos.DataNascimento),
    dataNascimento: normalizeSenadoDate(tseCandidate?.DT_NASCIMENTO ?? dadosBasicos.DataNascimento),
    estadoNascimento: tseCandidate?.SG_UF_NASCIMENTO ?? dadosBasicos.UfNaturalidade ?? null,
    naturalidade: dadosBasicos.Naturalidade ?? null,
    cpf: normalizeCpf(tseCandidate?.NR_CPF_CANDIDATO),
    identificadoresPublicos: {
      idNoTse: tseCandidate?.SQ_CANDIDATO ?? null,
      numeroCandidatura: tseCandidate?.NR_CANDIDATO ?? null,
      situacaoEleitoral: normalizeElectoralStatus(
        tseCandidate?.DS_SITUACAO_CANDIDATURA ?? "Nao integrada",
      ),
      referenciasSituacao: ["Regular", "Inelegível", "Cassado (histórico)"],
      idPublico: identificacao.CodigoPublicoNaLegAtual ?? row.external_id,
    },
    mandatos: mandates,
    carreiraPolitica:
      "Dados do Senado e do TSE já permitem identificar mandato atual, filiações, votações nominais recentes e histórico eleitoral básico.",
    sumarioIA: buildAiSummary({
      name: row.display_name,
      officeTitle: row.office_title,
      party: row.party_acronym,
      state: row.state,
      birthCity: dadosBasicos.Naturalidade ?? null,
      mandates,
    }),
    patrimonioDeclarado: patrimonioSection,
    historico: section(
      "partial",
      "Histórico resumido com base na ficha pública do Senado.",
      [
        `Tratamento parlamentar: ${identificacao.FormaTratamento ?? "não informado"}`,
        `Endereço parlamentar: ${dadosBasicos.EnderecoParlamentar ?? "não informado"}`,
        ...(tseCandidate?.DS_SIT_TOT_TURNO
          ? [`Resultado eleitoral mais recente encontrado: ${normalizeElectoralStatus(tseCandidate.DS_SIT_TOT_TURNO)}`]
          : []),
      ],
    ),
    empresasLigadas: companiesSection,
    doacoesRecebidas: summarizeCampaignFinance(2022, tseCampaignFinance),
    familiaresLigados: searchedButEmptySection("Familiares ligados ao político", [
      "Senado Federal",
      "TSE Dados Abertos",
      "TSE DivulgaCandContas",
    ]),
    contratosPublicos: pncpSections.contratosPublicos,
    licitacoes: pncpSections.licitacoes,
    movimentacoesSuspeitas: searchedButEmptySection("Movimentações financeiras suspeitas", [
      "CNJ DataJud",
      "STF Corte Aberta",
      "STJ Dados Abertos",
      "CNMP",
      "Diarios Oficiais",
    ]),
    votacoesEComportamento: votingSection,
    historicoProcessosEInvestigacoes: searchedButEmptySection(
      "Histórico de processos e investigações",
      [
        "CNJ DataJud",
        "STF Corte Aberta",
        "STJ Dados Abertos",
        "CNMP",
        "Diarios Oficiais",
      ],
    ),
    processos: searchedButEmptySection("Processos", [
      "CNJ DataJud",
      "STF Corte Aberta",
      "STJ Dados Abertos",
    ]),
    usoDeVerbaPublica: searchedButEmptySection("Uso de verba pública", [
      "Senado Federal",
      "Dados abertos do Senado",
      "Portal da Transparência",
      "Bases parlamentares públicas",
    ]),
    privilegiosERegalias,
    presencaPlenario: presenceSection,
    deteccaoProxyEmpresaFachada: searchedButEmptySection(
      "Detecção proxy de empresa de fachada",
      [
        "Receita Federal / dados societarios publicos",
        "TSE DivulgaCandContas",
        "PNCP",
        "Compras.gov.br",
      ],
    ),
    analiseNoticiasEscandalos: buildNewsAnalysisSection(news, [
      {
        label: "Senado Federal",
        url: row.source_url,
        descricao: "Ficha parlamentar oficial usada como documento primario.",
      },
      {
        label: "Tribunal Superior Eleitoral",
        url: tseCandidate ? TSE_DATASETS.candidatos(2022) : null,
        descricao: tseCandidate
          ? "Registro eleitoral oficial usado para cruzamento de identidade e historico."
          : null,
      },
    ]),
    scoreDeRisco: {
      score: risk.score,
      nivel: risk.nivel,
      explicacao: risk.explicacao,
    },
    ideologiaEstimada: {
      classificacao: ideologyForParty(row.party_acronym),
      baseadoEmPartido: row.party_acronym
        ? `Estimativa preliminar baseada no partido ${row.party_acronym}.`
        : "Partido não informado.",
      baseadoEmVotacoes:
        votacoes.length > 0
          ? "Leitura preliminar baseada em votações nominais recentes do Senado."
          : "Sem base suficiente nesta leitura.",
      baseadoEmDiscursos:
        discursos.length > 0
          ? "Foram encontrados discursos recentes, úteis para contextualização temática."
          : "O Senado não retornou discursos recentes nesta leitura.",
    },
    cargosPoliticos: section(
      cargos.length > 0 || comissoes.length > 0 ? "available" : "partial",
      cargos.length > 0 || comissoes.length > 0
        ? "Foram identificados cargos e participações em comissões ou grupos parlamentares no Senado."
        : "A base confirmou o mandato atual, mas não retornou cargos adicionais nesta leitura.",
      [
        ...mandates.map((mandate) => `${mandate.titulo} - ${mandate.casa}`),
        ...cargos.slice(0, 4).map(
          (cargo) =>
            `${cargo.IdentificacaoComissao?.SiglaComissao}: ${cargo.IdentificacaoComissao?.NomeComissao} (${cargo.DescricaoCargo})`,
        ),
        ...comissoes.slice(0, 4).map(
          (comissao) =>
            `${comissao.IdentificacaoComissao?.SiglaComissao}: ${comissao.IdentificacaoComissao?.NomeComissao} (${comissao.DescricaoParticipacao})`,
        ),
      ],
    ),
    historicoDeTrabalho: trabalhoSection,
    filiacao: section(
      filiacoes.length > 0 || row.party_acronym ? "available" : "partial",
      filiacoes.length > 0
        ? "Histórico de filiação partidária carregado da base oficial do Senado."
        : row.party_acronym
          ? "Filiação partidária atual identificada."
          : "Filiação partidária atual não foi identificada.",
      filiacoes.length > 0
        ? filiacoes.slice(0, 6).map((filiacao) => {
            const partido = filiacao.Partido?.SiglaPartido ?? filiacao.Partido?.NomePartido ?? "Partido";
            return `${partido} - filiação em ${filiacao.DataFiliacao ?? "data não informada"}${filiacao.DataDesfiliacao ? `, desfiliação em ${filiacao.DataDesfiliacao}` : ""}`;
          })
        : row.party_acronym
          ? [`${row.party_acronym}${row.party_name ? ` - ${row.party_name}` : ""}`]
          : [],
    ),
    estado: row.state,
    regiao: row.region,
    baseEleitoral: row.state
      ? `Base eleitoral principal associada ao estado ${row.state}.`
      : "Base eleitoral não inferida.",
    desempenhoEleitoral: desempenhoEleitoralSection,
    agendasEconomicas: economicAgendaSection,
    redesSociais: [],
    ultimasNoticias: news,
  };
}

async function buildTseCandidateDetail(row: DbPoliticianRow): Promise<PoliticianProfileDetail> {
  const seed = row.detail_json ? JSON.parse(row.detail_json) : null;
  const candidate = seed?.candidate ?? {};
  const year = Number(seed?.year ?? row.external_id.split(":")[0] ?? 2022);
  const [news, wikiContext] = await Promise.all([
    fetchGoogleNews(row.display_name, row.office_title, row.state),
    fetchWikipediaContext(row.full_name ?? row.display_name),
  ]);
  const wikidataEntity = await fetchWikidataEntity(wikiContext?.wikibaseItem);
  const assets = await lookupTseAssetsByYear(year, candidate.SG_UF ?? row.state, candidate.SQ_CANDIDATO).catch(
    () => [],
  );
  const tseCampaignFinance = await lookupTseCampaignFinanceByYear(
    year,
    candidate.SG_UF ?? row.state,
    candidate.SQ_CANDIDATO,
  ).catch(() => ({
    receitas: [],
    doadoresOriginarios: [],
    despesasContratadas: [],
    despesasPagas: [],
  }));
  const pncpSections = await buildPncpSectionsForPolitician(
    row.display_name,
    row.state,
    tseCampaignFinance,
  ).catch(() => ({
    contratosPublicos: searchedButEmptySection("Contratos públicos ligados ao político", [
      "PNCP",
      "TSE DivulgaCandContas",
      "Compras.gov.br",
      "Transferegov",
    ]),
    licitacoes: searchedButEmptySection("Licitações ligadas ao político", [
      "PNCP",
      "Compras.gov.br",
      "Portal da Transparencia",
    ]),
  }));
  const wikiBirthInfo = extractBirthInfoFromText(wikiContext?.extract ?? null);
  const wikidataBirthDate = extractWikidataTime(wikidataEntity, "P569");
  const wikidataBirthPlaceId = extractWikidataEntityId(wikidataEntity, "P19");
  const wikidataBirthPlaceLabel = await fetchWikidataLabel(wikidataBirthPlaceId);
  const inferredBirthState = inferStateFromPlaceLabel(wikidataBirthPlaceLabel);

  const mandates: PoliticianMandate[] = [
    {
      titulo: candidate.DS_CARGO ?? row.office_title,
      casa: "Histórico eleitoral TSE",
      estado: candidate.SG_UF ?? row.state,
      inicio: candidate.DT_ELEICAO ?? null,
      fim: null,
      status:
        normalizeElectoralStatus(candidate.DS_SITUACAO_CANDIDATURA) !== "Nao informado"
          ? normalizeElectoralStatus(candidate.DS_SITUACAO_CANDIDATURA)
          : normalizeElectoralStatus(candidate.DS_SIT_TOT_TURNO) !== "Nao informado"
            ? normalizeElectoralStatus(candidate.DS_SIT_TOT_TURNO)
            : "Registro eleitoral",
    },
  ];

  return {
    idade: calculateAge(candidate.DT_NASCIMENTO ?? wikidataBirthDate ?? wikiBirthInfo.birthDate),
    dataNascimento: candidate.DT_NASCIMENTO ?? wikidataBirthDate ?? wikiBirthInfo.birthDate ?? null,
    estadoNascimento: candidate.SG_UF_NASCIMENTO ?? inferredBirthState ?? null,
    naturalidade:
      candidate.NM_MUNICIPIO_NASCIMENTO ??
      candidate.NM_MUNICIPIO_NASCIMENTO_UE ??
      wikidataBirthPlaceLabel ??
      wikiBirthInfo.birthCity ??
      candidate.NM_UE_CANDIDATO ??
      null,
    cpf: normalizeCpf(candidate.NR_CPF_CANDIDATO),
    identificadoresPublicos: {
      idNoTse: candidate.SQ_CANDIDATO ?? row.external_id,
      numeroCandidatura: candidate.NR_CANDIDATO ?? null,
      situacaoEleitoral: normalizeElectoralStatus(
        candidate.DS_SITUACAO_CANDIDATURA ?? candidate.DS_SIT_TOT_TURNO ?? "N/D",
      ),
      referenciasSituacao: ["Regular", "Inelegível", "Cassado (histórico)"],
      idPublico: candidate.SQ_CANDIDATO ?? row.external_id,
    },
    mandatos: mandates,
    carreiraPolitica:
      "Perfil estruturado a partir do histórico eleitoral do TSE. Quando o político não está em exercício no Legislativo federal, esta ficha usa a candidatura pública como base principal.",
    sumarioIA: buildAiSummary({
      name: row.display_name,
      officeTitle: row.office_title,
      party: row.party_acronym,
      state: row.state,
      birthCity: null,
      mandates,
    }),
    patrimonioDeclarado: summarizeTsePatrimony(assets),
    historico: section(
      wikiContext?.extract ? "available" : "partial",
      wikiContext?.extract
        ? "Histórico consolidado com base no TSE e complementado por fonte não oficial verificada publicamente."
        : "Histórico eleitoral baseado no registro oficial de candidatura do TSE.",
      [
        `Ano da eleição: ${year}`,
        `Cargo: ${candidate.DS_CARGO ?? row.office_title}`,
        `Resultado: ${normalizeElectoralStatus(candidate.DS_SIT_TOT_TURNO)}`,
        `Grau de instrução: ${candidate.DS_GRAU_INSTRUCAO ?? "não informado"}`,
        ...(wikidataBirthPlaceLabel || wikidataBirthDate
          ? [
              `Complemento não oficial validável: nascimento ${wikidataBirthDate ?? "não informado"} em ${wikidataBirthPlaceLabel ?? "não informado"}`,
            ]
          : []),
        ...(wikiContext?.extract
          ? [
              {
                label: `Fonte nao oficial: ${wikiContext.title}`,
                value: "Wikipedia",
                descricao: wikiContext.extract,
                url: wikiContext.pageUrl,
              } as const,
            ]
          : []),
      ],
    ),
    empresasLigadas: summarizeCompaniesFromAssets(assets),
    doacoesRecebidas: summarizeCampaignFinance(year, tseCampaignFinance),
    familiaresLigados: searchedButEmptySection("Familiares ligados ao político", [
      "TSE Dados Abertos",
      "TSE DivulgaCandContas",
    ]),
    contratosPublicos: pncpSections.contratosPublicos,
    licitacoes: pncpSections.licitacoes,
    movimentacoesSuspeitas: searchedButEmptySection("Movimentações financeiras suspeitas", [
      "CNJ DataJud",
      "STF Corte Aberta",
      "STJ Dados Abertos",
      "CNMP",
      "Diarios Oficiais",
    ]),
    votacoesEComportamento: searchedButEmptySection("Votações e comportamento político", [
      "TSE Dados Abertos",
      "Camara dos Deputados",
      "Senado Federal",
      "assembleias e camaras locais quando aplicavel",
    ]),
    historicoProcessosEInvestigacoes: searchedButEmptySection(
      "Histórico de processos e investigações",
      [
        "CNJ DataJud",
        "STF Corte Aberta",
        "STJ Dados Abertos",
        "CNMP",
        "Diarios Oficiais",
      ],
    ),
    processos: searchedButEmptySection("Processos", [
      "CNJ DataJud",
      "STF Corte Aberta",
      "STJ Dados Abertos",
    ]),
    usoDeVerbaPublica: searchedButEmptySection("Uso de verba pública", [
      "Camara dos Deputados",
      "Senado Federal",
    ]),
    privilegiosERegalias: searchedButEmptySection(
      "Privilegios e regalias politicas",
      [
        "Camara dos Deputados",
        "Senado Federal",
      ],
    ),
    presencaPlenario: searchedButEmptySection("Presença em plenário", [
      "Camara dos Deputados",
      "Senado Federal",
      "assembleias e camaras locais quando aplicavel",
    ]),
    deteccaoProxyEmpresaFachada: searchedButEmptySection(
      "Detecção proxy de empresa de fachada",
      [
        "Receita Federal / dados societarios publicos",
        "TSE DivulgaCandContas",
        "PNCP",
        "Compras.gov.br",
      ],
    ),
    analiseNoticiasEscandalos: buildNewsAnalysisSection(news, [
      {
        label: "Base eleitoral do TSE",
        url: TSE_DATASETS.candidatos(year),
        descricao: "Arquivo oficial do TSE usado como documento primario para este registro.",
      },
    ]),
    scoreDeRisco: {
      score: 0,
      nivel: "baixo",
      explicacao: "",
    },
    ideologiaEstimada: {
      classificacao: ideologyForParty(row.party_acronym),
      baseadoEmPartido: row.party_acronym
        ? `Estimativa preliminar baseada no partido ${row.party_acronym}.`
        : "Partido não informado.",
      baseadoEmVotacoes: "Sem dados estruturados de votação para este registro eleitoral.",
      baseadoEmDiscursos: "Sem dados estruturados de discurso para este registro eleitoral.",
    },
    cargosPoliticos: section(
      "available",
      "Cargo eleitoral identificado no TSE.",
      mandates.map((mandate) => `${mandate.titulo} - ${mandate.status}`),
    ),
    historicoDeTrabalho: section(
      candidate.DS_OCUPACAO || wikiContext?.description ? "available" : "partial",
      candidate.DS_OCUPACAO
        ? "Histórico de trabalho estimado pela ocupação declarada ao TSE."
        : wikiContext?.description
          ? "Histórico de trabalho complementado por fonte pública não oficial."
          : "Não foi encontrada ocupação estruturada nesta leitura.",
      [
        ...(candidate.DS_OCUPACAO ? [`Ocupação declarada ao TSE: ${candidate.DS_OCUPACAO}`] : []),
        ...(wikiContext?.description
          ? [
              {
                label: "Fonte nao oficial complementar",
                value: "Wikipedia",
                descricao: wikiContext.description,
                url: wikiContext.pageUrl,
              } as const,
            ]
          : []),
      ],
    ),
    filiacao: section(
      row.party_acronym ? "available" : "partial",
      row.party_acronym ? "Filiação eleitoral identificada no TSE." : "Partido não informado.",
      row.party_acronym ? [`${row.party_acronym}${row.party_name ? ` - ${row.party_name}` : ""}`] : [],
    ),
    estado: row.state,
    regiao: row.region,
    baseEleitoral: row.state
      ? `Base eleitoral principal associada ao estado ${row.state}.`
      : "Base eleitoral não inferida.",
    desempenhoEleitoral: section(
      "available",
      "Desempenho eleitoral do registro localizado no TSE.",
      [
        `Cargo: ${candidate.DS_CARGO ?? row.office_title}`,
        `Situação da candidatura: ${normalizeElectoralStatus(candidate.DS_SITUACAO_CANDIDATURA)}`,
        `Situação no turno: ${normalizeElectoralStatus(candidate.DS_SIT_TOT_TURNO)}`,
      ],
    ),
    agendasEconomicas: searchedButEmptySection("Agendas econômicas", [
      "TSE Dados Abertos",
      "Camara dos Deputados",
      "Senado Federal",
      "assembleias e camaras locais quando aplicavel",
    ]),
    redesSociais: [],
    ultimasNoticias: news,
  };
}

async function enrichPoliticianDetail(row: DbPoliticianRow) {
  const attemptLogger = createFieldAttemptLogger();
  const baseDetail =
    row.source_house === "seed"
      ? await buildSeedPublicFigureDetail(row)
      : row.source_house === "camara"
      ? await buildDeputyDetail(row)
      : row.source_house === "senado"
        ? await buildSenatorDetail(row)
        : await buildTseCandidateDetail(row);
  if (row.source_house !== "seed") {
    await enrichDetailSectionsWithFallbacks(row, baseDetail);
  }
  const progressiveEnrichment = await runProgressiveFieldEnrichment(row, baseDetail, attemptLogger);

  const recalculatedRisk = computeRiskFromDetail(baseDetail, {
    sourceHouse: row.source_house,
    currentStatus: row.current_status,
    negativeNewsCount: analyzeNewsSignals(baseDetail.ultimasNoticias).negativeCount,
  });
  baseDetail.scoreDeRisco = recalculatedRisk;
  const groupedAttempts = groupFieldAttempts(progressiveEnrichment.attempts);
  const detail = attachDossierMetadata(row, baseDetail, groupedAttempts);

  const risk = recalculatedRisk;
  const news = detail.ultimasNoticias;
  const socials = detail.redesSociais;
  const structuredFields = detail.camposEstruturados;

  const db = openDb();
  ensureRequiredSourceCatalog(db);
  persistStructuredFields(db, row.slug, structuredFields);
  persistFieldAttempts(db, row.slug, progressiveEnrichment.attempts);
  db.prepare(
    `
      UPDATE politicians
      SET
        score_risco = @scoreRisco,
        nivel_risco = @nivelRisco,
        resumo = @resumo,
        website = COALESCE(@website, website),
        detail_json = @detailJson,
        social_profiles_json = @socialJson,
        latest_news_json = @newsJson,
        detail_status = 'complete',
        updated_at = @updatedAt
      WHERE id = @id
    `,
  ).run({
    id: row.id,
    scoreRisco: risk.score,
    nivelRisco: risk.nivel,
    resumo: detail.sumarioIA,
    website: progressiveEnrichment.website,
    detailJson: JSON.stringify(detail),
    socialJson: JSON.stringify(socials),
    newsJson: JSON.stringify(news),
    updatedAt: nowIso(),
  });
  db.close();

  return detail;
}

function detailNeedsRefresh(row: DbPoliticianRow) {
  if (!row.detail_json || row.detail_status !== "complete") return true;
  try {
    const parsed = JSON.parse(row.detail_json) as PoliticianProfileDetail;
    if (parsed.ultimasNoticias?.some((item) => !item.title)) {
      return true;
    }
    if (!parsed.presencaPlenario || !("cpf" in parsed)) {
      return true;
    }
    if (!parsed.dossieMeta || !parsed.camposEstruturados?.length) {
      return true;
    }
    if (
      parsed.identificadoresPublicos?.situacaoEleitoral === "#NE" ||
      parsed.identificadoresPublicos?.situacaoEleitoral === "N/D"
    ) {
      return true;
    }
    if (parsed.idade == null || !parsed.estadoNascimento || !parsed.ideologiaEstimada?.classificacao) {
      return true;
    }
    if (
      row.source_house === "camara" &&
      parsed.usoDeVerbaPublica?.status === "available" &&
      parsed.usoDeVerbaPublica.itens.some((item) => typeof item === "string")
    ) {
      return true;
    }
    if (!parsed.privilegiosERegalias) {
      return true;
    }
    if (!["alta", "media", "baixa"].includes(parsed.scoreDeRisco?.nivel ?? "")) {
      return true;
    }
    if (!parsed.scoreDeRisco?.explicacao?.includes("Metricas consideradas")) {
      return true;
    }
    if (
      parsed.analiseNoticiasEscandalos?.status === "available" &&
      parsed.analiseNoticiasEscandalos.itens.some((item) => typeof item === "string")
    ) {
      return true;
    }
    if (
      parsed.analiseNoticiasEscandalos &&
      (!parsed.analiseNoticiasEscandalos.itens.some(
        (item) => typeof item !== "string" && item.label.startsWith("Documento oficial:"),
      ) ||
        parsed.analiseNoticiasEscandalos.resumo.startsWith("Foram localizadas"))
    ) {
      return true;
    }
    if (
      !parsed.privilegiosERegalias.itens.some(
        (item) => typeof item !== "string" && item.label === "Salario bruto mensal do cargo",
      )
    ) {
      return true;
    }
    if (
      parsed.doacoesRecebidas?.resumo?.includes("não localizou registros estruturados") ||
      parsed.doacoesRecebidas?.resumo?.includes("nao localizou registros estruturados")
    ) {
      return true;
    }
    const hasCampaignFinanceFields = parsed.camposEstruturados?.some(
      (field) => field.campo === "receita_total",
    );
    if (!hasCampaignFinanceFields) {
      return true;
    }
    const receitaField = parsed.camposEstruturados?.find((field) => field.campo === "receita_total");
    const despesaField = parsed.camposEstruturados?.find((field) => field.campo === "despesa_total");
    if (
      parsed.doacoesRecebidas?.status === "available" &&
      parsed.doacoesRecebidas?.resumo?.includes("Receitas somam R$") &&
      `${receitaField?.valor ?? ""}` === "0" &&
      `${despesaField?.valor ?? ""}` === "0"
    ) {
      return true;
    }
    const multiSourceSections = [
      parsed.contratosPublicos,
      parsed.licitacoes,
      parsed.movimentacoesSuspeitas,
      parsed.historicoProcessosEInvestigacoes,
      parsed.processos,
      parsed.agendasEconomicas,
    ];
    if (
      multiSourceSections.some((sectionData) =>
        sectionData?.itens?.some(
          (item) =>
            typeof item === "string" &&
            normalizeText(item).startsWith("fonte consultada:"),
        ),
      )
    ) {
      return true;
    }
    if (
      parsed.doacoesRecebidas?.status === "available" &&
      [parsed.contratosPublicos, parsed.licitacoes].some(
        (sectionData) =>
          sectionData?.status === "partial" &&
          sectionData.itens.every((item) => typeof item === "string"),
      )
    ) {
      return true;
    }
    if (
      parsed.contratosPublicos?.status === "available" &&
      parsed.contratosPublicos.itens.some(
        (item) =>
          typeof item !== "string" &&
          !(item.descricao ?? "").includes("alta similaridade"),
      )
    ) {
      return true;
    }
  } catch (_error) {
    return true;
  }
  const updatedAt = Date.parse(row.updated_at);
  if (!Number.isFinite(updatedAt)) return true;
  return Date.now() - updatedAt > POLITICIANS_REFRESH_MS;
}

function shouldServeFastDetail(row: DbPoliticianRow) {
  if (detailNeedsRefresh(row)) {
    return true;
  }

  return (row.detail_json?.length ?? 0) > 250_000;
}

function buildFastPoliticianDetail(row: DbPoliticianRow): PoliticianProfileDetail {
  const seed =
    row.source_house === "tse" && row.detail_json ? JSON.parse(row.detail_json) : null;
  const candidate = seed?.candidate ?? {};
  const electionYear = Number(seed?.year ?? row.external_id.split(":")[0] ?? 0) || null;

  const mandates: PoliticianMandate[] = [
    {
      titulo: row.office_title,
      casa: mapListItem(row).casa,
      estado: row.state,
      inicio: candidate.DT_ELEICAO ?? null,
      fim: null,
      status: row.current_status ?? normalizeElectoralStatus(candidate.DS_SIT_TOT_TURNO) ?? "Em exercício",
    },
  ];

  const basicSection = (title: string) =>
    searchedButEmptySection(title, [
      row.source_house === "camara"
        ? "Camara dos Deputados"
        : row.source_house === "senado"
          ? "Senado Federal"
          : row.source_house === "seed"
            ? "Seed editorial TransBrasil"
          : "TSE Dados Abertos",
    ]);

  const fastDetail: PoliticianProfileDetail = {
    idade: calculateAge(candidate.DT_NASCIMENTO),
    dataNascimento: candidate.DT_NASCIMENTO ?? null,
    estadoNascimento: candidate.SG_UF_NASCIMENTO ?? null,
    naturalidade: candidate.NM_MUNICIPIO_NASCIMENTO ?? null,
    cpf: normalizeCpf(candidate.NR_CPF_CANDIDATO),
    identificadoresPublicos: {
      idNoTse: candidate.SQ_CANDIDATO ?? (row.source_house === "tse" ? row.external_id : null),
      numeroCandidatura: candidate.NR_CANDIDATO ?? null,
      situacaoEleitoral: normalizeElectoralStatus(
        candidate.DS_SITUACAO_CANDIDATURA ?? candidate.DS_SIT_TOT_TURNO ?? row.current_status ?? "N/D",
      ),
      referenciasSituacao: ["Leitura rápida a partir da base local"],
      idPublico: row.external_id,
    },
    mandatos: mandates,
    carreiraPolitica:
      row.current_status === "Em exercício"
        ? "Perfil rápido montado a partir da base local já sincronizada. O dossiê completo é enriquecido em segundo plano."
        : "Perfil rápido montado a partir da base eleitoral já indexada. O dossiê completo é enriquecido em segundo plano.",
    sumarioIA:
      row.resumo ||
      `${row.display_name} aparece na base sincronizada como ${row.office_title}${row.state ? ` por ${row.state}` : ""}.`,
    patrimonioDeclarado: basicSection("Patrimônio declarado ao TSE"),
    historico: section(
      "partial",
      "Versão rápida do histórico carregada do banco local para evitar espera no perfil.",
      [
        `Cargo atual/base: ${row.office_title}`,
        `Status atual: ${row.current_status ?? "não informado"}`,
        ...(row.party_acronym ? [`Partido: ${row.party_acronym}${row.party_name ? ` - ${row.party_name}` : ""}`] : []),
        ...(electionYear ? [`Ano eleitoral de referência: ${electionYear}`] : []),
      ],
    ),
    empresasLigadas: basicSection("Empresas ligadas ao político"),
    doacoesRecebidas: basicSection("Doações recebidas"),
    familiaresLigados: basicSection("Familiares ligados ao político"),
    contratosPublicos: basicSection("Contratos públicos ligados ao político"),
    licitacoes: basicSection("Licitações ligadas ao político"),
    movimentacoesSuspeitas: basicSection("Movimentações financeiras suspeitas"),
    votacoesEComportamento: basicSection("Votações e comportamento político"),
    historicoProcessosEInvestigacoes: basicSection("Histórico de processos e investigações"),
    processos: basicSection("Processos"),
    usoDeVerbaPublica: basicSection("Uso de verba pública"),
    privilegiosERegalias: basicSection("Privilégios e regalias políticas"),
    presencaPlenario: basicSection("Presença em plenário"),
    deteccaoProxyEmpresaFachada: basicSection("Detecção proxy de empresa de fachada"),
    analiseNoticiasEscandalos: basicSection("Análise de notícias e escândalos"),
    scoreDeRisco: {
      score: Math.round(row.score_risco ?? 0),
      nivel: row.nivel_risco || "medio",
      explicacao:
        "Leitura rápida baseada na informação já persistida no banco. O cálculo completo é refeito em segundo plano.",
    },
    ideologiaEstimada: {
      classificacao: row.ideologia_estimada ?? ideologyForParty(row.party_acronym),
      baseadoEmPartido: row.party_acronym
        ? `Estimativa preliminar baseada no partido ${row.party_acronym}.`
        : "Partido não informado.",
      baseadoEmVotacoes: "A leitura rápida não recalcula votações em tempo real.",
      baseadoEmDiscursos: "A leitura rápida não recalcula discursos em tempo real.",
    },
    cargosPoliticos: section(
      "available",
      "Cargo principal carregado imediatamente da base local.",
      mandates.map((mandate) => `${mandate.titulo} - ${mandate.casa}`),
    ),
    historicoDeTrabalho: basicSection("Histórico de trabalho"),
    filiacao: section(
      row.party_acronym ? "available" : "partial",
      row.party_acronym ? "Filiação carregada da base local." : "Filiação ainda não integrada nesta leitura rápida.",
      row.party_acronym ? [`${row.party_acronym}${row.party_name ? ` - ${row.party_name}` : ""}`] : [],
    ),
    estado: row.state,
    regiao: row.region,
    baseEleitoral: row.state
      ? `Base eleitoral principal associada ao estado ${row.state}.`
      : "Base eleitoral não inferida.",
    desempenhoEleitoral: section(
      electionYear || candidate.DS_CARGO ? "partial" : "unavailable",
      electionYear
        ? "Resumo eleitoral básico carregado da base local."
        : "Dados eleitorais detalhados ainda não carregados nesta leitura rápida.",
      [
        ...(candidate.DS_CARGO ? [`Cargo: ${candidate.DS_CARGO}`] : []),
        ...(candidate.DS_SIT_TOT_TURNO ? [`Resultado no turno: ${normalizeElectoralStatus(candidate.DS_SIT_TOT_TURNO)}`] : []),
        ...(candidate.NR_CANDIDATO ? [`Número de candidatura: ${candidate.NR_CANDIDATO}`] : []),
      ],
    ),
    agendasEconomicas: basicSection("Agendas econômicas"),
    redesSociais: row.social_profiles_json ? JSON.parse(row.social_profiles_json) : [],
    ultimasNoticias: row.latest_news_json ? JSON.parse(row.latest_news_json) : [],
  };

  return attachDossierMetadata(row, fastDetail);
}

async function buildSeedPublicFigureDetail(row: DbPoliticianRow) {
  const detail = buildFastPoliticianDetail(row);
  const [wikiContext, news] = await Promise.all([
    withTimeout(fetchWikipediaContext(row.full_name ?? row.display_name), 2500, null),
    withTimeout(fetchGoogleNews(row.display_name, row.office_title, row.state), 2500, [] as PoliticianNewsItem[]),
  ]);

  if (wikiContext?.extract) {
    detail.carreiraPolitica = wikiContext.extract;
    detail.sumarioIA = detail.sumarioIA || wikiContext.extract;
    detail.historico = section("partial", "Historico complementado por fonte publica aberta.", [
      wikiContext.extract,
    ]);
  }

  if (news.length > 0) {
    detail.ultimasNoticias = news.slice(0, 10);
  }

  return detail;
}

function queuePoliticianDetailRefresh(row: DbPoliticianRow) {
  if (!ENABLE_BACKGROUND_POLITICIAN_ENRICH) {
    return;
  }

  if (politicianDetailRefreshPromises.has(row.slug)) {
    return;
  }

  const refreshPromise = new Promise<void>((resolve) => {
    setTimeout(() => {
      void enrichPoliticianDetail(row)
        .then(() => undefined)
        .catch((error) => {
          console.error(`Erro ao enriquecer dossie de ${row.slug}:`, error);
        })
        .finally(() => {
          politicianDetailRefreshPromises.delete(row.slug);
          resolve();
        });
    }, 4000);
  });

  politicianDetailRefreshPromises.set(row.slug, refreshPromise);
}

function cachePoliticianDetailResponse(row: DbPoliticianRow, detail: PoliticianProfileDetail) {
  const response: PoliticianDetailResponse = {
    ...mapListItem(row),
    nomeCompleto: row.full_name,
    email: row.email,
    site: row.website,
    fonteUrl: row.source_url,
    atualizadoEm: row.updated_at,
    scoreRisco: detail.scoreDeRisco.score,
    nivelRisco: detail.scoreDeRisco.nivel,
    resumo: detail.sumarioIA,
    detalhe: detail,
  };

  politicianDetailResponseCache.set(row.slug, {
    expiresAt: Date.now() + POLITICIAN_DETAIL_CACHE_MS,
    updatedAt: row.updated_at,
    value: response,
  });

  return response;
}

async function findPoliticianRowsForPrewarm() {
  const preferredTerms = [
    "kim kataguiri",
    "nikolas ferreira",
    "renan calheiros",
    "lula da fonte",
    "romeu zema",
    "geraldo alckmin",
    "ricardo nunes",
    "eduardo paes",
  ];

  const db = openDb();
  const rows: DbPoliticianRow[] = [];
  const seen = new Set<string>();

  const addRows = (items: DbPoliticianRow[]) => {
    for (const item of items) {
      if (seen.has(item.slug)) continue;
      seen.add(item.slug);
      rows.push(item);
    }
  };

  for (const term of preferredTerms) {
    const items = db.prepare(
      `
        SELECT *
        FROM politicians
        WHERE current_status = 'Em exercício'
          AND (
            lower(display_name) LIKE @search
            OR lower(COALESCE(full_name, '')) LIKE @search
          )
        ORDER BY
          CASE
            WHEN lower(display_name) = @exact THEN 0
            WHEN lower(COALESCE(full_name, '')) = @exact THEN 1
            WHEN source_house IN ('camara', 'senado') THEN 2
            ELSE 3
          END,
          display_name ASC
        LIMIT 1
      `,
    ).all({
      exact: term.toLowerCase(),
      search: `%${term.toLowerCase()}%`,
    }) as DbPoliticianRow[];
    addRows(items);
  }

  const officePriorityRows = db.prepare(
    `
      SELECT *
      FROM politicians
      WHERE current_status = 'Em exercício'
        AND office_title IN (
          'PRESIDENTE',
          'VICE-PRESIDENTE',
          'GOVERNADOR',
          'Senador',
          'Deputado Federal'
        )
      ORDER BY
        CASE office_title
          WHEN 'PRESIDENTE' THEN 0
          WHEN 'VICE-PRESIDENTE' THEN 1
          WHEN 'GOVERNADOR' THEN 2
          WHEN 'Senador' THEN 3
          ELSE 4
        END,
        display_name ASC
      LIMIT 16
    `,
  ).all() as DbPoliticianRow[];
  addRows(officePriorityRows);

  db.close();
  return rows.slice(0, 24);
}

export async function prewarmPoliticianDetails() {
  if (!ENABLE_BACKGROUND_POLITICIAN_ENRICH) {
    return;
  }

  if (politicianPrewarmStarted) {
    return;
  }
  politicianPrewarmStarted = true;

  try {
    const rows = await findPoliticianRowsForPrewarm();
    for (const row of rows) {
      const fieldAttempts = loadPersistedFieldAttempts(row.slug);
      const detail = detailNeedsRefresh(row)
        ? buildFastPoliticianDetail(row)
        : attachDossierMetadata(
            row,
            JSON.parse(row.detail_json ?? "{}") as PoliticianProfileDetail,
            fieldAttempts,
          );
      cachePoliticianDetailResponse(row, detail);
    }
  } catch (error) {
    console.error("Erro ao preaquecer dossies politicos:", error);
  }
}

function hasFieldAttemptCoverage(fieldAttempts: Record<string, PoliticianFieldAttempt[]> | undefined) {
  return Boolean(fieldAttempts && Object.keys(fieldAttempts).length > 0);
}

function needsAggressiveDossierEnrichment(
  row: DbPoliticianRow,
  fieldAttempts: Record<string, PoliticianFieldAttempt[]> | undefined,
) {
  if (detailNeedsRefresh(row)) {
    return true;
  }

  if (!hasFieldAttemptCoverage(fieldAttempts)) {
    return true;
  }

  try {
    const parsed = JSON.parse(row.detail_json ?? "{}") as PoliticianProfileDetail;
    return !parsed.dossieMeta?.tentativasPorCampo;
  } catch (_error) {
    return true;
  }
}

export async function getPoliticianBySlug(
  slug: string,
  options?: { enrich?: "default" | "full" },
): Promise<PoliticianDetailResponse | null> {
  await syncPoliticiansIndexIfNeeded();

  const db = openDb();
  const row = db.prepare("SELECT * FROM politicians WHERE slug = ?").get(slug) as
    | DbPoliticianRow
    | undefined;
  db.close();

  if (!row) {
    return null;
  }

  const persistedFieldAttempts = loadPersistedFieldAttempts(row.slug);
  const forceFullEnrichment = options?.enrich === "full";
  const cached = politicianDetailResponseCache.get(slug);
  if (
    !forceFullEnrichment &&
    cached &&
    cached.expiresAt > Date.now() &&
    cached.updatedAt === row.updated_at
  ) {
    return cached.value;
  }

  let detail: PoliticianProfileDetail;
  if (forceFullEnrichment) {
    detail = await enrichPoliticianDetail(row);
  } else if (detailNeedsRefresh(row)) {
    // Default path should deliver an already hydrated dossier instead of a stale fast snapshot.
    detail = await enrichPoliticianDetail(row);
  } else if (shouldServeFastDetail(row)) {
    detail = attachDossierMetadata(row, buildFastPoliticianDetail(row), persistedFieldAttempts);
    queuePoliticianDetailRefresh(row);
  } else {
    detail = attachDossierMetadata(
      row,
      JSON.parse(row.detail_json ?? "{}") as PoliticianProfileDetail,
      persistedFieldAttempts,
    );
  }

  return cachePoliticianDetailResponse(row, detail);
}

async function resolvePhotoUrlForRow(row: DbPoliticianRow) {
  if (row.photo_url) {
    return row.photo_url;
  }

  const tseCandidates: Array<{ year: number; sqcand: string; state: string | null | undefined }> = [];

  if (row.source_house === "tse" && row.detail_json) {
    try {
      const seed = JSON.parse(row.detail_json);
      const year = Number(seed?.year ?? row.external_id.split(":")[0]);
      const candidate = seed?.candidate ?? {};
      const sqcand = String(candidate.SQ_CANDIDATO ?? "").trim();
      if (year && sqcand) {
        tseCandidates.push({
          year,
          sqcand,
          state: candidate.SG_UF ?? row.state,
        });
      }
    } catch (_error) {
      // ignore malformed seed
    }
  } else {
    const tseCandidate = await lookupTseCandidate(row).catch(() => null);
    const sqcand = String(tseCandidate?.SQ_CANDIDATO ?? "").trim();
    if (sqcand) {
      tseCandidates.push({
        year: 2022,
        sqcand,
        state: tseCandidate?.SG_UF ?? row.state,
      });
    }
  }

  for (const candidate of tseCandidates) {
    const urls = buildTsePhotoCandidates(candidate.year, candidate.state, candidate.sqcand);
    for (const url of urls) {
      if (await urlExists(url)) {
        return url;
      }
    }
  }

  return fetchWikipediaPhotoUrl(row.display_name);
}

export async function getPoliticianPhotoUrlBySlug(slug: string): Promise<string | null> {
  await syncPoliticiansIndexIfNeeded();

  const db = openDb();
  const row = db.prepare("SELECT * FROM politicians WHERE slug = ?").get(slug) as
    | DbPoliticianRow
    | undefined;
  db.close();

  if (!row) {
    return null;
  }

  const photoUrl = await resolvePhotoUrlForRow(row);
  if (!photoUrl) {
    return null;
  }

  if (!row.photo_url) {
    const writeDb = openDb();
    writeDb
      .prepare(
        `
          UPDATE politicians
          SET photo_url = ?, updated_at = ?
          WHERE id = ?
        `,
      )
      .run(photoUrl, nowIso(), row.id);
    writeDb.close();
  }

  return photoUrl;
}

export async function getPoliticianFacets() {
  const cached = getCachedPoliticianFacets();
  if (cached) {
    return cached;
  }
  await syncPoliticiansIndexIfNeeded();
  const db = openDb();
  const parties = db
    .prepare(
      "SELECT DISTINCT party_acronym FROM politicians WHERE party_acronym IS NOT NULL ORDER BY party_acronym ASC",
    )
    .all()
    .map((row: any) => row.party_acronym);
  const states = db
    .prepare("SELECT DISTINCT state FROM politicians WHERE state IS NOT NULL ORDER BY state ASC")
    .all()
    .map((row: any) => row.state);
  db.close();

  const result = { parties, states };
  setCachedPoliticianFacets(result);
  return result;
}

function parsePositiveInt(value: string | undefined, fallback: number) {
  if (!value) {
    return fallback;
  }

  const parsed = Number.parseInt(value, 10);
  if (!Number.isFinite(parsed) || parsed <= 0) {
    return fallback;
  }

  return parsed;
}

async function runDailyPoliticianDossierRefreshCycle() {
  await syncPoliticiansIndexIfNeeded();

  const batchLimit = parsePositiveInt(
    process.env.POLITICIAN_DOSSIER_REFRESH_BATCH_LIMIT,
    DEFAULT_DOSSIER_REFRESH_BATCH_LIMIT,
  );

  const db = openDb();
  const rows = db
    .prepare(
      `
        SELECT *
        FROM politicians
        WHERE current_status = 'Em exercício'
          AND source_house IN ('camara', 'senado', 'tse')
        ORDER BY
          CASE source_house
            WHEN 'camara' THEN 0
            WHEN 'senado' THEN 1
            ELSE 2
          END,
          updated_at ASC
        LIMIT @batchLimit
      `,
    )
    .all({ batchLimit }) as DbPoliticianRow[];
  db.close();

  let processed = 0;
  let enriched = 0;
  let skipped = 0;
  let failed = 0;

  for (const row of rows) {
    processed += 1;

    if (!detailNeedsRefresh(row)) {
      skipped += 1;
      continue;
    }

    try {
      await enrichPoliticianDetail(row);
      enriched += 1;
    } catch (error) {
      failed += 1;
      console.error(`[politicians-dossier-refresh] erro ao enriquecer ${row.slug}:`, error);
    }
  }

  console.info("[politicians-dossier-refresh] ciclo concluido", {
    processed,
    enriched,
    skipped,
    failed,
    batch_limit: batchLimit,
  });
}

function queueDailyPoliticianDossierRefreshCycle() {
  if (!globalThis.__transBrasilPoliticianDossierRefreshPromise) {
    globalThis.__transBrasilPoliticianDossierRefreshPromise = runDailyPoliticianDossierRefreshCycle()
      .catch((error) => {
        console.error("[politicians-dossier-refresh] falha no ciclo", error);
      })
      .finally(() => {
        globalThis.__transBrasilPoliticianDossierRefreshPromise = undefined;
      });
  }

  return globalThis.__transBrasilPoliticianDossierRefreshPromise;
}

export function scheduleDailyPoliticianDossierRefresh() {
  if (globalThis.__transBrasilPoliticianDossierRefreshInterval) {
    return;
  }

  const intervalMs = parsePositiveInt(
    process.env.POLITICIAN_DOSSIER_REFRESH_INTERVAL_MS,
    DEFAULT_DOSSIER_REFRESH_INTERVAL_MS,
  );
  const startupDelayMs = parsePositiveInt(
    process.env.POLITICIAN_DOSSIER_REFRESH_STARTUP_DELAY_MS,
    DEFAULT_DOSSIER_REFRESH_STARTUP_DELAY_MS,
  );
  const runOnStartup = process.env.POLITICIAN_DOSSIER_REFRESH_RUN_ON_STARTUP !== "false";

  if (runOnStartup) {
    setTimeout(() => {
      void queueDailyPoliticianDossierRefreshCycle();
    }, startupDelayMs);
  }

  globalThis.__transBrasilPoliticianDossierRefreshInterval = setInterval(() => {
    void queueDailyPoliticianDossierRefreshCycle();
  }, intervalMs);

  console.info("[politicians-dossier-refresh] agendado", {
    interval_ms: intervalMs,
    startup_delay_ms: runOnStartup ? startupDelayMs : null,
    run_on_startup: runOnStartup,
  });
}

