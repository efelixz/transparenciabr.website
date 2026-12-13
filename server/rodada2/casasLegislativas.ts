/**
 * Item 10 — Câmaras municipais e assembleias estaduais.
 *
 * Inventário honesto: só duas casas estaduais têm coletor no repo hoje
 * (ALMG/MG por API própria e ALEAM/AM por SAPL/Interlegis, ver
 * server/postgres/importStateAssemblyData.ts, almg.ts e saplAssembly.ts).
 * As demais entram como "nao_integrado" sem URL chutada. Câmaras municipais
 * não são listadas uma a uma (são milhares): entram no modelo quando houver
 * registro verificado com fonte. Nada aqui finge cobertura nacional.
 *
 * O parser SAPL é genérico (formato DRF do Interlegis, o mesmo já usado
 * para a ALEAM) para reaproveitar em qualquer casa que rode SAPL, sempre
 * com baseUrl oficial informada e verificada por quem integra.
 */
import { z } from "zod";
import { parsePublicHttpsUrl, readJsonCapped } from "../security/safeUrl";
import { officialRequest } from "../postgres/officialRequest";

export type CoberturaCasa = "integrado" | "parser_pronto_sem_importacao" | "nao_integrado" | "desconhecido";

export interface CasaLegislativa {
  id: string;
  nome: string;
  esfera: "estadual" | "municipal";
  uf: string;
  municipio?: string | null;
  sistema: "SAPL/Interlegis" | "API própria" | "desconhecido";
  /** Só quando verificada no repo/fonte oficial; null = não verificada. */
  urlDadosAbertos: string | null;
  cobertura: { parlamentares: CoberturaCasa; materias: CoberturaCasa; votacoes: CoberturaCasa };
  observacao: string;
  /** Data da última verificação registrada; null = nunca verificada nesta base. */
  verificadoEm: string | null;
}

const UFS_ESTADUAIS: Array<[string, string]> = [
  ["AC", "Acre"], ["AL", "Alagoas"], ["AP", "Amapá"], ["AM", "Amazonas"], ["BA", "Bahia"],
  ["CE", "Ceará"], ["DF", "Distrito Federal"], ["ES", "Espírito Santo"], ["GO", "Goiás"],
  ["MA", "Maranhão"], ["MT", "Mato Grosso"], ["MS", "Mato Grosso do Sul"], ["MG", "Minas Gerais"],
  ["PA", "Pará"], ["PB", "Paraíba"], ["PR", "Paraná"], ["PE", "Pernambuco"], ["PI", "Piauí"],
  ["RJ", "Rio de Janeiro"], ["RN", "Rio Grande do Norte"], ["RS", "Rio Grande do Sul"],
  ["RO", "Rondônia"], ["RR", "Roraima"], ["SC", "Santa Catarina"], ["SP", "São Paulo"],
  ["SE", "Sergipe"], ["TO", "Tocantins"],
];

/**
 * Inventário estadual a partir do que o repo comprova. Nome genérico da casa
 * por UF (DF: Câmara Legislativa); URL e sistema só onde há coletor real.
 */
export function inventarioAssembleiasEstaduais(): CasaLegislativa[] {
  return UFS_ESTADUAIS.map(([uf, nomeUf]) => {
    const base: CasaLegislativa = {
      id: `assembleia-${uf.toLowerCase()}`,
      nome: uf === "DF" ? "Câmara Legislativa do Distrito Federal" : `Assembleia Legislativa de ${nomeUf}`,
      esfera: "estadual",
      uf,
      sistema: "desconhecido",
      urlDadosAbertos: null,
      cobertura: { parlamentares: "nao_integrado", materias: "nao_integrado", votacoes: "nao_integrado" },
      observacao: "Sem coletor nesta base; sistema e URL de dados abertos não verificados nesta rodada.",
      verificadoEm: null,
    };
    if (uf === "MG") {
      return {
        ...base,
        nome: "Assembleia Legislativa de Minas Gerais (ALMG)",
        sistema: "API própria",
        urlDadosAbertos: "https://dadosabertos.almg.gov.br/api/v2",
        cobertura: { parlamentares: "integrado", materias: "nao_integrado", votacoes: "nao_integrado" },
        observacao: "Parlamentares integrados via server/postgres/almg.ts; matérias e votações ainda não.",
      };
    }
    if (uf === "AM") {
      return {
        ...base,
        nome: "Assembleia Legislativa do Amazonas (ALEAM)",
        sistema: "SAPL/Interlegis",
        urlDadosAbertos: "https://sapl.al.am.leg.br",
        cobertura: { parlamentares: "integrado", materias: "nao_integrado", votacoes: "nao_integrado" },
        observacao: "Parlamentares integrados via server/postgres/saplAssembly.ts (SAPL); matérias e votações ainda não.",
      };
    }
    return base;
  });
}

export interface ResumoCobertura {
  casasNoInventario: number;
  parlamentaresIntegrados: number;
  aviso: string;
}

/** Resumo só sobre o inventário conhecido — não é cobertura nacional. */
export function resumoCobertura(casas: CasaLegislativa[]): ResumoCobertura {
  return {
    casasNoInventario: casas.length,
    parlamentaresIntegrados: casas.filter((c) => c.cobertura.parlamentares === "integrado").length,
    aviso:
      "Cobertura contada apenas sobre as casas deste inventário. Câmaras municipais só entram com registro verificado e fonte oficial; ausência aqui é lacuna da base, não ausência da casa.",
  };
}

/* ---------------------------------------------------------- parser SAPL */

const paginaSaplSchema = z.object({
  results: z.array(z.unknown()),
  pagination: z.object({
    total_entries: z.number().int().nonnegative(),
    total_pages: z.number().int().nonnegative(),
    page: z.number().int().positive(),
  }),
});

const parlamentarSaplSchema = z.object({
  id: z.number().int(),
  nome_parlamentar: z.string().trim().min(1),
  nome_completo: z.string().trim().min(1),
  ativo: z.boolean(),
  email: z.string().nullable().optional(),
});

export interface ParlamentarSaplNormalizado {
  idExterno: string;
  nomeParlamentar: string;
  nomeCompleto: string;
  ativo: boolean;
  /** Só e-mail com formato válido; inválido vira null, não é corrigido. */
  email: string | null;
  fonteUrl: string;
}

export function validarBaseSapl(baseUrl: string): string {
  // https público, sem credencial/porta alternativa/host interno literal.
  let url: URL;
  try {
    url = parsePublicHttpsUrl(baseUrl);
  } catch {
    throw new Error("Base SAPL deve ser HTTPS oficial da casa");
  }
  return url.origin + url.pathname.replace(/\/$/, "");
}

export function urlsSapl(baseUrl: string) {
  const base = validarBaseSapl(baseUrl);
  return {
    parlamentares: `${base}/api/parlamentares/parlamentar/`,
    mandatos: `${base}/api/parlamentares/mandato/`,
    legislaturas: `${base}/api/parlamentares/legislatura/`,
    materias: `${base}/api/materia/materialegislativa/`,
  };
}

/** Parse de uma página SAPL; página divergente ou total incoerente = erro. */
export function parsePaginaSapl(payload: unknown, paginaEsperada: number): { registros: unknown[]; total: number; totalPaginas: number } {
  const pagina = paginaSaplSchema.parse(payload);
  if (pagina.pagination.page !== paginaEsperada) throw new Error("SAPL ignorou a página solicitada");
  return { registros: pagina.results, total: pagina.pagination.total_entries, totalPaginas: pagina.pagination.total_pages };
}

/** Normaliza parlamentares SAPL de qualquer casa; duplicado = erro, não dedup silencioso. */
export function parseParlamentaresSapl(registros: unknown[], baseUrl: string): ParlamentarSaplNormalizado[] {
  const base = validarBaseSapl(baseUrl);
  const parlamentares = registros.map((registro) => parlamentarSaplSchema.parse(registro));
  if (new Set(parlamentares.map((p) => p.id)).size !== parlamentares.length) {
    throw new Error("SAPL repetiu um identificador parlamentar");
  }
  return parlamentares.map((p) => ({
    idExterno: String(p.id),
    nomeParlamentar: p.nome_parlamentar,
    nomeCompleto: p.nome_completo,
    ativo: p.ativo,
    email: p.email && /^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(p.email) ? p.email : null,
    fonteUrl: `${base}/api/parlamentares/parlamentar/${p.id}/`,
  }));
}

/**
 * Coleta paginada SAPL com fetch injetável (testável sem rede). Snapshot
 * incompleto é erro — quem chama preserva o snapshot anterior, como já faz
 * o coletor da ALEAM. Não grava nada: persistência é da integração.
 */
export async function coletarParlamentaresSapl(
  baseUrl: string,
  fetchFn?: typeof fetch,
  limitePaginas = 100,
): Promise<ParlamentarSaplNormalizado[]> {
  const { parlamentares } = urlsSapl(baseUrl);
  const registros: unknown[] = [];
  let total = 0;
  for (let pagina = 1; ; pagina++) {
    if (pagina > limitePaginas) throw new Error("Paginação SAPL excedeu o limite");
    const url = new URL(parlamentares);
    url.searchParams.set("page_size", "100");
    url.searchParams.set("page", String(pagina));
    const init = { headers: { Accept: "application/json" }, signal: AbortSignal.timeout(20_000) };
    const resposta = fetchFn
      ? await fetchFn(url, init)
      : await officialRequest(url.toString(), init, { attempts: 1, maxBytes: 5 * 1024 * 1024 });
    if (!resposta.ok) throw new Error(`SAPL respondeu HTTP ${resposta.status}`);
    const { registros: daPagina, total: totalInformado, totalPaginas } = parsePaginaSapl(await readJsonCapped(resposta, 5 * 1024 * 1024), pagina);
    registros.push(...daPagina);
    total = totalInformado;
    if (pagina >= totalPaginas) break;
  }
  if (registros.length !== total) throw new Error("SAPL retornou um snapshot incompleto");
  return parseParlamentaresSapl(registros, baseUrl);
}
