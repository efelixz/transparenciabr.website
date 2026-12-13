/**
 * Lista 3 · Rodada 2 (itens 6–10) — ponto único de integração.
 * O coordenador monta em server/index.ts (arquivo compartilhado, fora desta
 * frente):  import { registerLista3Rodada2Routes } from "./lista3/rodada2";
 *           registerLista3Rodada2Routes(app, { ...loaders });
 * Rotas sob /api/lista3/rodada2:
 *   POST /impostos/estimar        (cálculo puro, faixa rotulada, nada persistido)
 *   POST /financiamento/simular   (Price/SAC/aluguel, sem promessa de banco)
 *   GET  /imovel-bairro?municipio=&uf=&bairro=&tipo=aluguel|venda
 *   POST /transito/tempo          (estimativa com premissas)
 *   GET  /transito?municipio=&uf= (dado oficial + promessas com fonte)
 *   GET  /qualidade-ar?municipio=&uf=&maxIdadeHoras=
 * Sem loaders injetados, leitura responde lacuna explícita (nunca inventa).
 */
import { Router, type Express, type RequestHandler } from "express";
import { estimarCargaImpostos, validarEntradaImpostos, type EntradaImpostos } from "./impostos";
import { simularFinanciamento, validarEntradaFinanciamento, type EntradaFinanciamento } from "./financiamento";
import { consultarImovelBairro, type RegistroIndiceImovel } from "./imovelBairro";
import { consultarTransitoCidade, estimarTempoDeslocamento, validarEntradaTempo,
         type EntradaTempo, type PromessaMobilidade, type RegistroTransito } from "./transito";
import { consultarQualidadeAr, type RegistroQualidadeAr } from "./qualidadeAr";

export * from "./fonte";
export * from "./impostos";
export * from "./financiamento";
export * from "./imovelBairro";
export * from "./transito";
export * from "./qualidadeAr";

export type Lista3Rodada2Deps = {
  carregarIndicesImovel?: () => RegistroIndiceImovel[] | Promise<RegistroIndiceImovel[]>;
  carregarRegistrosTransito?: () => RegistroTransito[] | Promise<RegistroTransito[]>;
  carregarPromessasMobilidade?: () => PromessaMobilidade[] | Promise<PromessaMobilidade[]>;
  carregarQualidadeAr?: () => RegistroQualidadeAr[] | Promise<RegistroQualidadeAr[]>;
  /** Relógio injetável p/ teste da idade do dado do ar. */
  agora?: () => Date;
};

const q = (v: unknown) => (typeof v === "string" && v.trim() ? v.trim() : undefined);
const erroMunicipio: RequestHandler = (_req, res) =>
  res.status(400).json({ status: "erro", motivo: "Informe municipio e uf (2 letras); sem geolocalização obrigatória." });
const municipioOk = (m?: string, uf?: string) => !!m && !!uf && /^[A-Za-z]{2}$/.test(uf);

export function createLista3Rodada2Router(deps: Lista3Rodada2Deps = {}): Router {
  const r = Router();

  r.post("/impostos/estimar", (req, res) => {
    const entrada = (req.body ?? {}) as Partial<EntradaImpostos>;
    const problemas = validarEntradaImpostos(entrada);
    if (problemas.length) return res.status(400).json({ status: "erro", problemas });
    return res.json(estimarCargaImpostos(entrada as EntradaImpostos));
  });

  r.post("/financiamento/simular", (req, res) => {
    const entrada = (req.body ?? {}) as Partial<EntradaFinanciamento>;
    const problemas = validarEntradaFinanciamento(entrada);
    if (problemas.length) return res.status(400).json({ status: "erro", problemas });
    return res.json(simularFinanciamento(entrada as EntradaFinanciamento));
  });

  r.get("/imovel-bairro", async (req, res) => {
    const municipio = q(req.query.municipio), uf = q(req.query.uf);
    if (!municipioOk(municipio, uf)) return erroMunicipio(req, res, () => {});
    const tipo = q(req.query.tipo) ?? "aluguel";
    if (tipo !== "aluguel" && tipo !== "venda")
      return res.status(400).json({ status: "erro", motivo: "tipo deve ser aluguel|venda" });
    return res.json(consultarImovelBairro(await (deps.carregarIndicesImovel?.() ?? []),
      { municipioNome: municipio!, uf: uf!, bairro: q(req.query.bairro), tipo }));
  });

  r.post("/transito/tempo", (req, res) => {
    const entrada = (req.body ?? {}) as Partial<EntradaTempo>;
    const problemas = validarEntradaTempo(entrada);
    if (problemas.length) return res.status(400).json({ status: "erro", problemas });
    return res.json(estimarTempoDeslocamento(entrada as EntradaTempo));
  });

  r.get("/transito", async (req, res) => {
    const municipio = q(req.query.municipio), uf = q(req.query.uf);
    if (!municipioOk(municipio, uf)) return erroMunicipio(req, res, () => {});
    const [registros, promessas] = await Promise.all([
      deps.carregarRegistrosTransito?.() ?? [], deps.carregarPromessasMobilidade?.() ?? []]);
    return res.json(consultarTransitoCidade(registros, promessas, { municipioNome: municipio!, uf: uf! }));
  });

  r.get("/qualidade-ar", async (req, res) => {
    const municipio = q(req.query.municipio), uf = q(req.query.uf);
    if (!municipioOk(municipio, uf)) return erroMunicipio(req, res, () => {});
    const maxIdadeHoras = q(req.query.maxIdadeHoras) ? Number(req.query.maxIdadeHoras) : undefined;
    try {
      return res.json(consultarQualidadeAr(await (deps.carregarQualidadeAr?.() ?? []),
        { municipioNome: municipio!, uf: uf!, agora: deps.agora?.() ?? new Date(), maxIdadeHoras }));
    } catch (e) { return res.status(422).json({ status: "erro", motivo: (e as Error).message }); }
  });

  return r;
}

export function registerLista3Rodada2Routes(app: Express, deps: Lista3Rodada2Deps = {}): void {
  app.use("/api/lista3/rodada2", createLista3Rodada2Router(deps));
}
