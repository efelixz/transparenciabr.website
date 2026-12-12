import type { Express, Request, RequestHandler, Response } from "express";
import { z } from "zod";
import {
  fetchCamaraEventosDeputado,
  resumirPresenca,
  type PresencaRegistro,
} from "./presencaAgenda";
import {
  fetchPortalEmendasAno,
  resumirEmendas,
  type EmendaRegistro,
} from "./emendas";
import {
  buildPatrimonioSerie,
  type IndiceInflacaoOficial,
  type PatrimonioEntrada,
} from "./patrimonio";
import {
  buildFinanciamentoResumo,
  removerDocumentos,
  type FinanciamentoEntrada,
  type VinculoVerificado,
} from "./financiamento";

/**
 * Rodada 1 — rotas prontas para integração (coordenador liga em
 * server/index.ts com UMA chamada; este arquivo não edita o index):
 *
 *   import { registerRodada1Routes } from "./rodada1/routes";
 *   registerRodada1Routes(app, {
 *     carregarPatrimonio: async (slug) => [...],   // politician_assets + field_values
 *     carregarFinanciamento: async (slug) => [...],// field_values de doações
 *     // opcionais: carregarPresencaSenado, vinculosVerificados, indiceInflacao
 *   });
 *
 * Sem loader injetado, a rota responde 200 com status "lacuna" explícita
 * (nunca dado inventado, nunca 500). Envelope único:
 * { status: "ok"|"parcial"|"lacuna", fonte, coletadoEm, lacunas, dados }
 */

export interface Rodada1Deps {
  carregarPresencaCamara?: (
    idExterno: string,
    periodo: { dataInicio?: string; dataFim?: string },
  ) => Promise<{ registros: PresencaRegistro[]; fonteUrl: string; truncado?: boolean }>;
  /** Só lista oficial explícita do Senado; sem isto, lacuna declarada. */
  carregarPresencaSenado?: (
    idExterno: string,
    periodo: { dataInicio?: string; dataFim?: string },
  ) => Promise<{ registros: PresencaRegistro[]; fonteUrl: string }>;
  carregarEmendasAno?: (ano: number) => Promise<{ emendas: EmendaRegistro[]; fonteUrl: string }>;
  carregarPatrimonio?: (slug: string) => Promise<PatrimonioEntrada[] | null>;
  carregarFinanciamento?: (slug: string) => Promise<FinanciamentoEntrada[] | null>;
  vinculosVerificados?: Record<string, VinculoVerificado>;
  indiceInflacao?: IndiceInflacaoOficial;
}

type EnvelopeStatus = "ok" | "parcial" | "lacuna";

function responder(
  res: Response,
  status: EnvelopeStatus,
  fonte: string,
  lacunas: string[],
  dados: unknown,
) {
  res.json({ status, fonte, coletadoEm: new Date().toISOString(), lacunas, dados });
}

const dataIso = z.string().regex(/^\d{4}-\d{2}-\d{2}$/, "data deve ser AAAA-MM-DD");
const presencaQuery = z.object({
  casa: z.enum(["camara", "senado"]),
  idExterno: z.string().regex(/^\d+$/, "idExterno deve ser o código oficial numérico"),
  dataInicio: dataIso.optional(),
  dataFim: dataIso.optional(),
});
const emendasQuery = z.object({
  ano: z.coerce.number().int().min(2014).max(new Date().getFullYear()),
  autor: z.string().trim().min(2).max(120).optional(),
  uf: z.string().regex(/^[A-Z]{2}$/).optional(),
  municipio: z.string().trim().min(2).max(120).optional(),
  limite: z.coerce.number().int().min(1).max(200).default(50),
});
const slugParam = z.object({ slug: z.string().regex(/^[a-z0-9][a-z0-9-]{0,120}$/) });

const normalizar = (valor: string) =>
  valor.normalize("NFD").replace(/[\u0300-\u036f]/g, "").toLowerCase();

// Cache em memória por ano: o ZIP anual do Portal é pesado. O coordenador
// deve substituir por importador/snapshot; aqui só evita re-download.
const cacheEmendas = new Map<number, { emendas: EmendaRegistro[]; fonteUrl: string; em: number }>();
const CACHE_EMENDAS_MS = 6 * 60 * 60 * 1000;

export function registerRodada1Routes(
  app: Pick<Express, "get">,
  deps: Rodada1Deps = {},
): void {
  const presenca: RequestHandler = async (req: Request, res: Response) => {
    const parsed = presencaQuery.safeParse(req.query);
    if (!parsed.success) {
      res.status(400).json({ erro: "Parâmetros inválidos", detalhes: parsed.error.issues.map((i) => i.message) });
      return;
    }
    const { casa, idExterno, dataInicio, dataFim } = parsed.data;
    try {
      if (casa === "senado" && !deps.carregarPresencaSenado) {
        responder(
          res,
          "lacuna",
          "Senado Federal — dados abertos (legis.senado.leg.br)",
          [
            "Lista oficial de presença do Senado ainda não integrada; presença não é inferida de votação, discurso ou pauta.",
          ],
          resumirPresenca([]),
        );
        return;
      }
      const resultado =
        casa === "camara"
          ? await (deps.carregarPresencaCamara ?? fetchCamaraEventosDeputado)(idExterno, { dataInicio, dataFim })
          : await deps.carregarPresencaSenado!(idExterno, { dataInicio, dataFim });
      const resumo = resumirPresenca(resultado.registros);
      const lacunas = [...resumo.lacunas];
      if ("truncado" in resultado && resultado.truncado) {
        lacunas.push("Consulta paginada atingiu o teto de páginas; período pode estar incompleto.");
      }
      responder(
        res,
        lacunas.length ? "parcial" : "ok",
        casa === "camara" ? "Câmara dos Deputados — Dados Abertos" : "Senado Federal — dados abertos",
        lacunas,
        { ...resumo, fonteUrl: resultado.fonteUrl },
      );
    } catch {
      res.status(502).json({ erro: "Fonte oficial indisponível no momento; tente novamente." });
    }
  };

  const emendas: RequestHandler = async (req: Request, res: Response) => {
    const parsed = emendasQuery.safeParse(req.query);
    if (!parsed.success) {
      res.status(400).json({ erro: "Parâmetros inválidos", detalhes: parsed.error.issues.map((i) => i.message) });
      return;
    }
    const { ano, autor, uf, municipio, limite } = parsed.data;
    try {
      let base = cacheEmendas.get(ano);
      if (!base || Date.now() - base.em > CACHE_EMENDAS_MS) {
        const carregado = await (deps.carregarEmendasAno ?? fetchPortalEmendasAno)(ano);
        base = { ...carregado, em: Date.now() };
        cacheEmendas.set(ano, base);
      }
      let filtradas = base.emendas;
      if (autor) filtradas = filtradas.filter((e) => e.autorNome && normalizar(e.autorNome).includes(normalizar(autor)));
      if (uf) filtradas = filtradas.filter((e) => e.uf === uf);
      if (municipio) {
        filtradas = filtradas.filter(
          (e) => e.municipio && normalizar(e.municipio).includes(normalizar(municipio)),
        );
      }
      const resumo = resumirEmendas(filtradas);
      responder(res, resumo.lacunas.length ? "parcial" : "ok", "Portal da Transparência (CGU) — emendas parlamentares", resumo.lacunas, {
        ano,
        fonteUrl: base.fonteUrl,
        filtroAutorEhBuscaTextual: Boolean(autor),
        notaVinculo: autor
          ? "Filtro por autor é busca textual no nome como a fonte escreve; não é vínculo verificado com político da base."
          : null,
        resumo,
        emendas: filtradas.slice(0, limite),
        totalFiltradas: filtradas.length,
        limiteAplicado: limite,
      });
    } catch {
      res.status(502).json({ erro: "Fonte oficial indisponível no momento; tente novamente." });
    }
  };

  const patrimonio: RequestHandler = async (req: Request, res: Response) => {
    const parsed = slugParam.safeParse(req.params);
    if (!parsed.success) {
      res.status(400).json({ erro: "Slug inválido" });
      return;
    }
    if (!deps.carregarPatrimonio) {
      responder(
        res,
        "lacuna",
        "TSE — bens declarados em candidatura",
        ["Loader de patrimônio não ligado pelo coordenador (politician_assets/field_values)."],
        buildPatrimonioSerie([]),
      );
      return;
    }
    try {
      const entradas = await deps.carregarPatrimonio(parsed.data.slug);
      if (!entradas) {
        responder(res, "lacuna", "TSE — bens declarados em candidatura",
          ["Perfil sem declarações de bens importadas ou não localizado."], buildPatrimonioSerie([]));
        return;
      }
      const serie = buildPatrimonioSerie(entradas, { indiceInflacao: deps.indiceInflacao });
      responder(res, serie.lacunas.length ? "parcial" : "ok", "TSE — bens declarados em candidatura", serie.lacunas, serie);
    } catch {
      res.status(502).json({ erro: "Falha ao ler a base local; tente novamente." });
    }
  };

  const financiamento: RequestHandler = async (req: Request, res: Response) => {
    const parsed = slugParam.safeParse(req.params);
    if (!parsed.success) {
      res.status(400).json({ erro: "Slug inválido" });
      return;
    }
    if (!deps.carregarFinanciamento) {
      responder(
        res,
        "lacuna",
        "TSE — prestação de contas de campanha",
        ["Loader de financiamento não ligado pelo coordenador (field_values de doações)."],
        buildFinanciamentoResumo([]),
      );
      return;
    }
    try {
      const entradas = await deps.carregarFinanciamento(parsed.data.slug);
      if (!entradas) {
        responder(res, "lacuna", "TSE — prestação de contas de campanha",
          ["Perfil sem prestação de contas importada ou não localizado."], buildFinanciamentoResumo([]));
        return;
      }
      const resumo = buildFinanciamentoResumo(entradas, { vinculosVerificados: deps.vinculosVerificados });
      // Segunda barreira anti-vazamento antes de sair pela rede.
      responder(res, resumo.lacunas.length ? "parcial" : "ok", "TSE — prestação de contas de campanha",
        resumo.lacunas, removerDocumentos(resumo));
    } catch {
      res.status(502).json({ erro: "Falha ao ler a base local; tente novamente." });
    }
  };

  app.get("/api/rodada1/presenca-agenda", presenca);
  app.get("/api/rodada1/emendas", emendas);
  app.get("/api/rodada1/politicos/:slug/patrimonio", patrimonio);
  app.get("/api/rodada1/politicos/:slug/financiamento", financiamento);
}
