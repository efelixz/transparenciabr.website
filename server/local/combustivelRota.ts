/**
 * Rota exportável: GET /api/local/combustivel?state=SP&city=São Paulo&produto=GASOLINA
 * (registro em server/index.ts é do coordenador; ver docs/ANP_COMBUSTIVEL.md).
 *
 * Estados honestos, sempre HTTP 200 com `status` explícito (exceto filtro
 * inválido = 400): "ok" (série do município), "municipio-sem-coleta" (há
 * cobertura importada do produto, mas este município não está na amostra —
 * ausência não é preço zero nem município sem posto), "sem-dados" (nada
 * importado ainda) e "indisponivel" (tabela/banco fora). A UI mostra a
 * lacuna; nenhum preço é estimado aqui.
 *
 * Comparação estado/nacional só na mesma semana/produto/unidade da semana
 * mais recente do município, ponderada pelas coletas (regra saoComparaveis).
 * Decomposição (produto/impostos/distribuição/revenda) NÃO sai do CSV de
 * revenda: volta como lacuna explícita até haver fonte própria verificável.
 */
import type { RequestHandler } from "express";
import { z } from "zod";
import { ANP_SHPC_FONTE } from "./anpPrecos";
import { normalizarNomeMunicipio } from "./combustivelCasamento";
import {
  criarRepositorioCombustivelPg,
  isTabelaCombustivelAusente,
  type ResultadoConsultaCombustivel,
} from "./combustivelRepositorio";

/** Produtos publicados pela SHPC (docs/CAMADA_LOCAL.md). */
export const ANP_PRODUTOS = [
  "GASOLINA",
  "GASOLINA ADITIVADA",
  "ETANOL",
  "DIESEL",
  "DIESEL S10",
  "GNV",
  "GLP",
] as const;

const querySchema = z
  .object({
    state: z
      .string()
      .trim()
      .transform((value) => value.toUpperCase())
      .pipe(z.string().regex(/^[A-Z]{2}$/, "UF inválida"))
      .optional(),
    city: z.string().trim().min(1).max(200).optional(),
    ibgeId: z.coerce.number().int().min(1000000).max(9999999).optional(),
    produto: z
      .string()
      .trim()
      .transform((value) => value.toUpperCase().replace(/\s+/g, " "))
      .pipe(z.enum(ANP_PRODUTOS))
      .default("GASOLINA"),
    semanas: z.coerce.number().int().min(1).max(52).default(12),
  })
  .refine((value) => value.ibgeId !== undefined || (value.state !== undefined && value.city !== undefined), {
    message: "Informe ibgeId ou state+city.",
  });

export const COMBUSTIVEL_LIMITACOES = [
  "Pesquisa por amostra de revendas da ANP: a média é da amostra coletada, não de todos os postos do município.",
  "Município fora da amostra numa semana não tem preço publicado naquela semana; ausência não é zero.",
  "Unidades diferentes (R$/litro, R$/m³, R$/13 kg) não se comparam entre si.",
  "O CSV de revenda traz o preço final de venda; ele não decompõe produto, impostos, distribuição e margem de revenda.",
] as const;

export type CombustivelCidadeResponse = {
  status: "ok" | "municipio-sem-coleta" | "sem-dados" | "indisponivel";
  /** Explicação curta do estado, para a UI não precisar adivinhar. */
  detalhe: string;
  consulta: { state: string | null; city: string | null; ibgeId: number | null; produto: string; semanas: number };
  municipio: ResultadoConsultaCombustivel["municipio"];
  produto: string;
  unidade: string | null;
  serie: ResultadoConsultaCombustivel["serie"];
  comparacao: ResultadoConsultaCombustivel["comparacao"];
  cobertura: ResultadoConsultaCombustivel["cobertura"];
  decomposicao: { status: "indisponivel"; motivo: string };
  limitacoes: string[];
  fonte: { nome: string; pagina: string };
};

const DECOMPOSICAO_INDISPONIVEL = {
  status: "indisponivel" as const,
  motivo:
    "Sem decomposição: o CSV da ANP usado aqui é o preço final de revenda e não separa produto, impostos, distribuição e margem. Decompor exige fonte própria verificável (ex.: ANP/SEFAZ/Confaz) do mesmo período, ainda não integrada.",
};

export type ConsultarCombustivelCidade = (consulta: {
  uf: string;
  municipioIbgeId?: number;
  municipioNomeNormalizado?: string;
  produto: string;
  semanas: number;
}) => Promise<ResultadoConsultaCombustivel>;

export function criarHandleCombustivelCidade(
  consultar: ConsultarCombustivelCidade = (consulta) => criarRepositorioCombustivelPg().consultarCidade(consulta),
): RequestHandler {
  return async (req, res, next) => {
    const parsed = querySchema.safeParse(req.query);
    if (!parsed.success) {
      res.status(400).json({ error: "Filtros de combustível inválidos. Informe state+city (ou ibgeId) e um produto da ANP." });
      return;
    }
    const { state, city, ibgeId, produto, semanas } = parsed.data;
    const base: Omit<CombustivelCidadeResponse, "status" | "detalhe"> = {
      consulta: { state: state ?? null, city: city ?? null, ibgeId: ibgeId ?? null, produto, semanas },
      municipio: null,
      produto,
      unidade: null,
      serie: [],
      comparacao: null,
      cobertura: { semanaMaisRecente: null, municipiosNaSemanaMaisRecente: 0, coletadoEm: null },
      decomposicao: DECOMPOSICAO_INDISPONIVEL,
      limitacoes: [...COMBUSTIVEL_LIMITACOES],
      fonte: { nome: ANP_SHPC_FONTE.nome, pagina: ANP_SHPC_FONTE.pagina },
    };
    try {
      const resultado = await consultar({
        uf: state || "",
        municipioIbgeId: ibgeId,
        municipioNomeNormalizado: city ? normalizarNomeMunicipio(city) : undefined,
        produto,
        semanas,
      });
      res.setHeader("Cache-Control", "public, max-age=300, stale-while-revalidate=3600");
      if (resultado.serie.length && resultado.municipio) {
        res.json({
          ...base,
          status: "ok",
          detalhe: "Preço médio da amostra de revendas coletada pela ANP no município, por semana.",
          municipio: resultado.municipio,
          unidade: resultado.unidade,
          serie: resultado.serie,
          comparacao: resultado.comparacao,
          cobertura: resultado.cobertura,
        } satisfies CombustivelCidadeResponse);
        return;
      }
      if (resultado.cobertura.semanaMaisRecente) {
        res.json({
          ...base,
          status: "municipio-sem-coleta",
          detalhe:
            "Há coleta importada deste produto, mas este município não aparece na amostra da ANP no período consultado. Isso é lacuna da amostra, não preço zero nem ausência de postos.",
          cobertura: resultado.cobertura,
        } satisfies CombustivelCidadeResponse);
        return;
      }
      res.json({
        ...base,
        status: "sem-dados",
        detalhe: "Nenhuma coleta da ANP deste produto foi importada ainda. Sem importação, não há preço para mostrar — e nenhum é estimado.",
        cobertura: resultado.cobertura,
      } satisfies CombustivelCidadeResponse);
    } catch (error) {
      if (isTabelaCombustivelAusente(error)) {
        res.setHeader("Cache-Control", "public, max-age=60, stale-while-revalidate=300");
        res.json({
          ...base,
          status: "indisponivel",
          detalhe: "A base de preços da ANP ainda não foi criada/importada neste ambiente.",
        } satisfies CombustivelCidadeResponse);
        return;
      }
      next(error);
    }
  };
}

/** Handler pronto para o coordenador registrar em server/index.ts. */
export const handleCombustivelCidade: RequestHandler = criarHandleCombustivelCidade();
