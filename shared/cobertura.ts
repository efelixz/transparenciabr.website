/**
 * Lista 5 · Rodada 3 (item 15) — inventário de cobertura em código.
 *
 * Transcrição fiel de docs/COBERTURA_DADOS_VOTO_CONSCIENTE.md (matriz por
 * módulo + seções de blog/listas). Três estados, nunca misturados:
 * "producao" = verificado no site público na data indicada;
 * "codigo-local" = implementado e testado localmente, SEM publicação —
 * código local não é cobertura; "lacuna" = sem fonte integrada ou
 * aguardando decisão. Atualizar esta página exige atualizar o documento
 * de inventário (e vice-versa); o teste shared/cobertura.spec.ts confere
 * que cada módulo abaixo continua citado no documento-fonte.
 */

export const COBERTURA_ATUALIZADO_EM = "2026-12-12";
export const COBERTURA_DOCUMENTO_FONTE = "docs/COBERTURA_DADOS_VOTO_CONSCIENTE.md";

export type EstadoCobertura = "producao" | "codigo-local" | "lacuna";

export interface ModuloCobertura {
  /** Nome do módulo como citado no documento de inventário. */
  modulo: string;
  /** O que está no site público, verificado na data do inventário. */
  producao: string;
  /** O que existe só no código local, ainda não publicado/importado. */
  codigoLocal: string;
  /** Lacuna principal, nomeada — nunca presumida como coberta. */
  lacuna: string;
}

export const MODULOS_COBERTURA: readonly ModuloCobertura[] = [
  {
    modulo: "Políticos e cargos",
    producao: "513 deputados e 80 dos 81 senadores; Executivo, governadores e ex-presidentes ausentes da base.",
    codigoLocal: "Correções de exibição do perfil e cadastro de figuras notáveis, ainda não publicados.",
    lacuna: "Importar Executivo, governadores, ex-presidentes e a cadeira faltante do Senado; demais assembleias estaduais.",
  },
  {
    modulo: "Localidades (UF/município)",
    producao: "UF no cadastro e radar estadual parcial; município só onde há dado importado.",
    codigoLocal: "Piloto São Paulo/SP reutilizável, com população oficial do IBGE.",
    lacuna: "Base municipal de eleitos ligada por código IBGE e cidades além do piloto.",
  },
  {
    modulo: "Atividade legislativa e agendas",
    producao: "Matérias recentes e agenda na página de votações.",
    codigoLocal: "Busca com sinônimos e fichas de impacto de matérias específicas.",
    lacuna: "Anos anteriores, matérias estaduais e discursos/comissões completos.",
  },
  {
    modulo: "Votações nominais",
    producao: "Votos históricos parciais; a lista de votos do perfil retornava erro na verificação.",
    codigoLocal: "Importador Câmara+Senado com janela, paginação e tela de como votou, sem importação nova em produção.",
    lacuna: "Rodar a importação recente e o histórico da legislatura em janelas.",
  },
  {
    modulo: "Presença",
    producao: "Presença indisponível nas fichas auditadas.",
    codigoLocal: "Presença da Câmara por ano explícito; presença declarada no registro do voto, sem inferência.",
    lacuna: "O Senado não publica lista de presença — lacuna permanente, nunca calculada a partir de votos.",
  },
  {
    modulo: "Remuneração e gastos",
    producao: "Cotas parlamentares e remuneração parciais.",
    codigoLocal: "Módulo de gastos com dinheiro público em duas camadas (oficial e imprensa rotulada, nunca somadas).",
    lacuna: "Importação após publicação, série longa e gastos de governadores e câmaras municipais.",
  },
  {
    modulo: "Patrimônio e doações (TSE)",
    producao: "Bens e doações de eleições recentes casados; federais sem bens/doações na ficha.",
    codigoLocal: "Bens com itens e tipos, doações de vários anos separadas por tipo de doador.",
    lacuna: "Vínculo verificado entre parlamentar federal e registro do TSE; anos anteriores a 2024.",
  },
  {
    modulo: "Histórico eleitoral e filiação",
    producao: "Registros eleitorais recentes e partido atual no cadastro.",
    codigoLocal: "Situação final, reeleição e coligação/federação a partir do TSE.",
    lacuna: "Candidaturas anteriores, votos recebidos e histórico de filiação com datas.",
  },
  {
    modulo: "Contratos (PNCP)",
    producao: "Contratos em janela curta, com a cobertura exibida na página.",
    codigoLocal: "Filtros por período e valor, histórico por ano e custo por habitante com IBGE.",
    lacuna: "Histórico acumulado, aditivos e licitação relacionada.",
  },
  {
    modulo: "Radar, ANP e transporte",
    producao: "Radar parcial, sem índices compostos integrados.",
    codigoLocal: "Preço de combustível da ANP por município e transporte de São Paulo com fonte por campo, nada importado ainda.",
    lacuna: "Primeira importação da ANP, decomposição do preço e transporte de outras cidades.",
  },
  {
    modulo: "Indicadores e economia",
    producao: "Séries oficiais do Banco Central e do IBGE; análise em regras rotuladas, sem IA configurada.",
    codigoLocal: "Fallback de provedores de IA com estado nomeado e cache.",
    lacuna: "Chave de IA em produção ou regras como estado permanente; indicadores municipais.",
  },
  {
    modulo: "Score",
    producao: "Versão antiga do score, zerada nas fichas auditadas por falta de cobertura de coleta.",
    codigoLocal: "Nova versão separando completude da coleta e confirmação, sem somar as duas.",
    lacuna: "Recálculo em lote após publicação.",
  },
  {
    modulo: "Escândalos e dossiês",
    producao: "Nenhum dossiê confirmado e itens apenas em monitoramento, sem documento oficial vinculado.",
    codigoLocal: "Busca por sinônimos dos temas, deduplicação e rótulos honestos de status.",
    lacuna: "Curadoria com documento primário, vínculo pessoa–documento, contraditório e revisão dupla; temas históricos ausentes.",
  },
  {
    modulo: "Verificador",
    producao: "Busca por proposição nas duas casas legislativas.",
    codigoLocal: "Estados distintos para indisponível e não localizado, com selo de que não usa IA.",
    lacuna: "Verificação completa de afirmações com fontes cruzadas é projeto próprio.",
  },
  {
    modulo: "Como isso te afeta?",
    producao: "Componente em contratos públicos com análise parcial rotulada.",
    codigoLocal: "Fichas de impacto de matérias, combustível e transporte, separando fato, inferência e hipótese.",
    lacuna: "Matéria e votação genéricas, economia e dossiê revisado.",
  },
  {
    modulo: "Blog automatizado",
    producao: "Nada publicado: o blog ainda não está no site público.",
    codigoLocal: "Coleta de fonte oficial, rascunho com resumo automático rotulado e fila de revisão com gate editorial.",
    lacuna: "Publicação, coleta real em produção e revisor nomeado — sem revisor, nenhum post publica.",
  },
];
