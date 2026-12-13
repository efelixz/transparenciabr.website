/**
 * Lista 3 · Rodada 3 · Item 15 — Concursos e vagas públicas.
 *
 * Guardas:
 * - vaga só existe a partir de edital com fonte oficial e link oficial do
 *   edital; nenhuma vaga é inventada ou completada;
 * - salário/vagas/prazo ausentes no edital viram lacuna (null), nunca zero
 *   nem estimativa;
 * - inscrição encerrada = "expirado", rotulado e FORA da listagem padrão
 *   (só aparece com incluirExpirados explícito, como histórico);
 * - filtro por cidade (IBGE; nome+UF rotulado) e escolaridade declarada
 *   no edital; loader com fetch/URL injetados, endpoint a confirmar.
 */
import { z } from "zod";
import { dataIsoValida, sustentaFatoOficial, urlHttpValida, type FonteDocumental } from "../../rodada2/fonte";

export type Escolaridade = "fundamental" | "medio" | "tecnico" | "superior" | "nao_informada";
export type EstadoConcurso = "inscricoes_abertas" | "ainda_nao_abriram" | "expirado" | "sem_prazo_publicado";

export interface Concurso {
  id: string;
  orgao: string;
  cargo: string;
  vagas: number | null;
  salarioReais: number | null;
  escolaridade: Escolaridade;
  cidadeNome: string | null;
  uf: string | null;
  municipioIbgeId: number | null;
  inscricaoInicio: string | null;
  inscricaoFim: string | null;
  linkEditalOficial: string;
  fonte: FonteDocumental;
  lacunas: string[];
}

const concursoSchema = z.object({
  id: z.string().min(1),
  orgao: z.string().min(1),
  cargo: z.string().min(1),
  vagas: z.number().int().nonnegative().nullable().optional(),
  salarioReais: z.number().finite().nonnegative().nullable().optional(),
  escolaridade: z.enum(["fundamental", "medio", "tecnico", "superior", "nao_informada"]).default("nao_informada"),
  cidadeNome: z.string().nullable().optional(),
  uf: z.string().nullable().optional(),
  municipioIbgeId: z.number().int().nullable().optional(),
  inscricaoInicio: z.string().nullable().optional(),
  inscricaoFim: z.string().nullable().optional(),
  linkEditalOficial: z.string().min(1),
  fonte: z.object({
    nome: z.string().min(1),
    url: z.string().min(1),
    tipo: z.enum(["oficial", "documento_publico", "noticia"]),
    publicadoEm: z.string().nullable().optional(),
    coletadoEm: z.string().min(1),
  }),
});

function dataOuNull(valor: string | null | undefined, campo: string, lacunas: string[]): string | null {
  if (!valor) {
    lacunas.push(`${campo} não publicado neste edital`);
    return null;
  }
  const raw = valor.slice(0, 10);
  if (!dataIsoValida(raw)) {
    lacunas.push(`${campo} em formato inválido ("${valor}"): tratado como ausente`);
    return null;
  }
  return raw;
}

export function parseConcurso(value: unknown): Concurso {
  const record = concursoSchema.parse(value);
  const fonte: FonteDocumental = { ...record.fonte, publicadoEm: record.fonte.publicadoEm ?? null };
  if (!sustentaFatoOficial(fonte)) {
    throw new Error("Concurso sem fonte oficial/documento público do edital não é exibido");
  }
  if (!urlHttpValida(record.linkEditalOficial)) {
    throw new Error("Concurso sem link oficial do edital não é exibido");
  }
  const lacunas: string[] = [];
  if (record.salarioReais == null) lacunas.push("salário não publicado neste registro do edital");
  if (record.vagas == null) lacunas.push("número de vagas não publicado neste registro do edital");
  if (record.escolaridade === "nao_informada") lacunas.push("escolaridade exigida não estruturada neste registro");
  const inscricaoInicio = dataOuNull(record.inscricaoInicio, "início das inscrições", lacunas);
  const inscricaoFim = dataOuNull(record.inscricaoFim, "fim das inscrições", lacunas);
  if (inscricaoInicio && inscricaoFim && inscricaoFim < inscricaoInicio) {
    throw new Error("Prazo de inscrição invertido no edital: registro descartado");
  }
  const uf = record.uf?.toUpperCase() ?? null;
  return {
    id: record.id,
    orgao: record.orgao,
    cargo: record.cargo,
    vagas: record.vagas ?? null,
    salarioReais: record.salarioReais ?? null,
    escolaridade: record.escolaridade,
    cidadeNome: record.cidadeNome ?? null,
    uf: uf && /^[A-Z]{2}$/.test(uf) ? uf : null,
    municipioIbgeId:
      record.municipioIbgeId != null && record.municipioIbgeId >= 1000000 && record.municipioIbgeId <= 9999999
        ? record.municipioIbgeId
        : null,
    inscricaoInicio,
    inscricaoFim,
    linkEditalOficial: record.linkEditalOficial,
    fonte,
    lacunas,
  };
}

export function estadoConcurso(concurso: Concurso, hoje: string): EstadoConcurso {
  if (!dataIsoValida(hoje)) throw new Error("hoje deve ser AAAA-MM-DD válido");
  if (!concurso.inscricaoFim) return "sem_prazo_publicado";
  if (concurso.inscricaoFim < hoje) return "expirado";
  if (concurso.inscricaoInicio && concurso.inscricaoInicio > hoje) return "ainda_nao_abriram";
  return "inscricoes_abertas";
}

function normalizarTexto(valor: string): string {
  return valor.normalize("NFD").replace(/[\u0300-\u036f]/g, "").toLowerCase().trim();
}

export function filtrarConcursos(
  concursos: Concurso[],
  filtros: {
    hoje: string;
    uf?: string | null;
    municipioIbgeId?: number | null;
    cidadeNome?: string | null;
    escolaridade?: Escolaridade | null;
    incluirExpirados?: boolean;
  },
) {
  const comEstado = concursos.map((concurso) => {
    const estado = estadoConcurso(concurso, filtros.hoje);
    const correspondenciaCidade: "ibge" | "nome" | null =
      filtros.municipioIbgeId != null && concurso.municipioIbgeId === filtros.municipioIbgeId
        ? "ibge"
        : filtros.cidadeNome && concurso.cidadeNome &&
            normalizarTexto(concurso.cidadeNome) === normalizarTexto(filtros.cidadeNome)
          ? "nome"
          : null;
    return { ...concurso, estado, rotulo: estado === "expirado" ? "Expirado — inscrições encerradas" : null, correspondenciaCidade };
  });
  const filtrados = comEstado.filter((concurso) => {
    if (filtros.uf && concurso.uf !== filtros.uf.toUpperCase()) return false;
    if ((filtros.municipioIbgeId != null || filtros.cidadeNome) && !concurso.correspondenciaCidade) return false;
    if (filtros.escolaridade && concurso.escolaridade !== filtros.escolaridade) return false;
    return true;
  });
  const expirados = filtrados.filter((c) => c.estado === "expirado");
  const visiveis = filtros.incluirExpirados ? filtrados : filtrados.filter((c) => c.estado !== "expirado");
  return {
    concursos: visiveis.sort((a, b) => (a.inscricaoFim ?? "9999").localeCompare(b.inscricaoFim ?? "9999")),
    expiradosOcultos: filtros.incluirExpirados ? 0 : expirados.length,
    lacuna: visiveis.length
      ? null
      : "Nenhum concurso com edital oficial coletado para este filtro nesta base. Ausência aqui não prova que não haja edital publicado — confira o diário oficial do órgão.",
  };
}

/** Loader com fetch/URL injetados; inválidos contados e descartados. */
export async function carregarConcursos(deps: {
  fetchJson: (url: string) => Promise<unknown>;
  url: string;
}): Promise<{ concursos: Concurso[]; descartados: number }> {
  const bruto = await deps.fetchJson(deps.url);
  const itens = Array.isArray(bruto) ? bruto : ((bruto as { concursos?: unknown[] })?.concursos ?? []);
  const concursos: Concurso[] = [];
  let descartados = 0;
  for (const item of itens) {
    try {
      concursos.push(parseConcurso(item));
    } catch {
      descartados += 1;
    }
  }
  return { concursos, descartados };
}
