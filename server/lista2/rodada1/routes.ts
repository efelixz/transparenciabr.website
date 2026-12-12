import type { Express, Request, RequestHandler, Response } from "express";
import { z } from "zod";
import type { RreoRow } from "../../fiscal/siconfi";
import { responderPergunta, type BuscaLoaders } from "./buscaNatural";
import { montarEleicao2026, type CandidatoTse, type Cargo2026 } from "./eleicao2026";
import { resumirImpostoPorFuncao } from "./imposto";
import { resumirSupersalarios, TETO_PADRAO, type FolhaRegistroPublicado, type TetoParametrizado } from "./folha";
import { montarPerfilEmpresa, type EmpresaLoaders } from "./empresa";
import type { Envelope } from "./tipos";

/**
 * Lista 2 · Rodada 1 — rotas prontas; coordenador monta com UMA chamada:
 *
 *   import { registerLista2Rodada1Routes } from "./lista2/rodada1/routes";
 *   registerLista2Rodada1Routes(app, { ...loaders });
 *
 * Sem loader, cada rota responde 200 com status "lacuna" explícita.
 * Envelope: { status, fonte, fonteUrl, periodo, limitacoes, lacunas, dados, coletadoEm }
 */
export interface Lista2Rodada1Deps extends BuscaLoaders, EmpresaLoaders {
  carregarCandidatosTse?: (cargo: Cargo2026, uf: string | null) => Promise<CandidatoTse[]>;
  /** Linhas do RREO Anexo 02 (fetchRreo de server/fiscal/siconfi.ts). */
  carregarRreoAnexo02?: (q: { ano: number; bimestre: number; ibge: number; esfera: "E" | "M" | "U" }) => Promise<RreoRow[]>;
  carregarFolhaPublicada?: (q: { orgao?: string; periodo?: string }) => Promise<FolhaRegistroPublicado[]>;
  teto?: TetoParametrizado;
  hoje?: () => string;
}

function responder<T>(res: Response, env: Envelope<T>) {
  res.json({ ...env, coletadoEm: new Date().toISOString() });
}
const invalido = (res: Response, erro: z.ZodError) =>
  res.status(400).json({ erro: "Parâmetros inválidos", detalhes: erro.issues.map((i) => i.message) });
const indisponivel = (res: Response) =>
  res.status(502).json({ erro: "Fonte oficial/base indisponível no momento; tente novamente." });

const perguntaQuery = z.object({ q: z.string().trim().min(3).max(300) });
const eleicaoQuery = z.object({
  uf: z.string().regex(/^[A-Za-z]{2}$/).optional(),
  municipio: z.string().trim().min(2).max(120).optional(),
});
const impostoQuery = z.object({
  ano: z.coerce.number().int().min(2013).max(2100),
  bimestre: z.coerce.number().int().min(1).max(6).default(6),
  ibge: z.coerce.number().int().positive(),
  esfera: z.enum(["E", "M", "U"]),
  coluna: z.string().trim().min(3).max(120),
  ente: z.string().trim().max(120).optional(),
});
const folhaQuery = z.object({
  orgao: z.string().trim().min(2).max(120).optional(),
  periodo: z.string().regex(/^\d{4}-\d{2}$/).optional(),
});

export function registerLista2Rodada1Routes(app: Pick<Express, "get">, deps: Lista2Rodada1Deps = {}): void {
  const impostoEnvelope = async (q: z.infer<typeof impostoQuery>) => {
    if (!deps.carregarRreoAnexo02)
      return resumirImpostoPorFuncao([], { coluna: q.coluna, ente: q.ente ?? null });
    const linhas = await deps.carregarRreoAnexo02(q);
    return resumirImpostoPorFuncao(linhas, { coluna: q.coluna, ente: q.ente ?? null });
  };
  const folhaEnvelope = async (q: z.infer<typeof folhaQuery>) => {
    const registros = deps.carregarFolhaPublicada ? await deps.carregarFolhaPublicada(q) : [];
    return resumirSupersalarios(registros, deps.teto ?? TETO_PADRAO);
  };

  const pergunta: RequestHandler = async (req: Request, res: Response) => {
    const parsed = perguntaQuery.safeParse(req.query);
    if (!parsed.success) return invalido(res, parsed.error);
    try {
      responder(res, await responderPergunta(parsed.data.q, {
        ...deps,
        responderImposto: deps.responderImposto ??
          (async (ano) => {
            // Sem ente/coluna na pergunta, não há como escolher o RREO: lacuna guiada.
            const env = resumirImpostoPorFuncao([], { coluna: "" });
            env.lacunas.unshift(
              `Informe ente (IBGE), esfera, ano${ano ? ` (pergunta citou ${ano})` : ""} e coluna do RREO Anexo 02 via /api/lista2/rodada1/imposto.`);
            return env;
          }),
        responderSupersalarios: deps.responderSupersalarios ?? (() => folhaEnvelope({})),
        responderEmpresa: deps.responderEmpresa ?? ((cnpj) => montarPerfilEmpresa(cnpj, deps)),
      }));
    } catch { indisponivel(res); }
  };

  const eleicao: RequestHandler = async (req: Request, res: Response) => {
    const parsed = eleicaoQuery.safeParse(req.query);
    if (!parsed.success) return invalido(res, parsed.error);
    try {
      responder(res, await montarEleicao2026(
        { uf: parsed.data.uf ?? null, municipio: parsed.data.municipio ?? null, hoje: deps.hoje?.() },
        deps.carregarCandidatosTse,
      ));
    } catch { indisponivel(res); }
  };

  const imposto: RequestHandler = async (req: Request, res: Response) => {
    const parsed = impostoQuery.safeParse(req.query);
    if (!parsed.success) return invalido(res, parsed.error);
    try { responder(res, await impostoEnvelope(parsed.data)); } catch { indisponivel(res); }
  };

  const folha: RequestHandler = async (req: Request, res: Response) => {
    const parsed = folhaQuery.safeParse(req.query);
    if (!parsed.success) return invalido(res, parsed.error);
    try { responder(res, await folhaEnvelope(parsed.data)); } catch { indisponivel(res); }
  };

  const empresa: RequestHandler = async (req: Request, res: Response) => {
    try {
      responder(res, await montarPerfilEmpresa(String(req.params.cnpj ?? ""), deps));
    } catch (e) {
      if (e instanceof Error && /CNPJ/.test(e.message))
        res.status(400).json({ erro: "CNPJ inválido (dígitos verificadores). Documento de pessoa física não é aceito aqui." });
      else indisponivel(res);
    }
  };

  app.get("/api/lista2/rodada1/pergunta", pergunta);
  app.get("/api/lista2/rodada1/eleicao-2026", eleicao);
  app.get("/api/lista2/rodada1/imposto", imposto);
  app.get("/api/lista2/rodada1/folha/supersalarios", folha);
  app.get("/api/lista2/rodada1/empresa/:cnpj", empresa);
}
