/**
 * Lista 2 · Rodada 3 (itens 11–15) — ponto único de integração.
 * O coordenador monta em server/index.ts (arquivo compartilhado, fora desta
 * frente):  import { registerLista2Rodada3Routes } from "./lista2/rodada3";
 *           registerLista2Rodada3Routes(app, { ...loaders });
 * Rotas sob /api/lista2/rodada3:
 *   POST /aposentadoria/simular   (corpo mínimo, nada persistido)
 *   GET  /combustivel/ranking?produto=GASOLINA&uf=SP&municipio=SAO PAULO
 *   GET  /cesta-basica?municipio=&uf=&periodo=AAAA-MM
 *   GET  /escolas?municipio=&uf=
 *   GET  /saude?municipio=&uf=&tipo=ubs|hospital
 * Sem loaders injetados, leitura responde lacuna explícita (nunca inventa).
 */
import { Router, type Express, type RequestHandler } from "express";
import { simularAposentadoria, validarEntrada, type EntradaSimulacao } from "./aposentadoria";
import { rankingCombustivel, type AgregadoMunicipio, type PostoAnp } from "./combustivelRanking";
import { consultarCesta, type RegistroCesta, type SalarioMinimoOficial } from "./cestaBasica";
import { consultarEscolas, type Escola } from "./escolas";
import { consultarSaude, type UnidadeSaude } from "./saude";

export * from "./fonte";
export * from "./aposentadoria";
export * from "./combustivelRanking";
export * from "./cestaBasica";
export * from "./escolas";
export * from "./saude";

export type Lista2Rodada3Deps = {
  carregarAgregadosAnp?: () => AgregadoMunicipio[] | Promise<AgregadoMunicipio[]>;
  carregarPostosAnp?: () => PostoAnp[] | Promise<PostoAnp[]>;
  carregarCestas?: () => RegistroCesta[] | Promise<RegistroCesta[]>;
  carregarSalariosMinimos?: () => SalarioMinimoOficial[] | Promise<SalarioMinimoOficial[]>;
  carregarEscolas?: () => Escola[] | Promise<Escola[]>;
  carregarUnidadesSaude?: () => UnidadeSaude[] | Promise<UnidadeSaude[]>;
};

const q = (v: unknown) => (typeof v === "string" && v.trim() ? v.trim() : undefined);
const erroMunicipio: RequestHandler = (_req, res) =>
  res.status(400).json({ status: "erro", motivo: "Informe municipio e uf (2 letras); sem geolocalização obrigatória." });
const municipioOk = (m?: string, uf?: string) => !!m && !!uf && /^[A-Za-z]{2}$/.test(uf);

export function createLista2Rodada3Router(deps: Lista2Rodada3Deps = {}): Router {
  const r = Router();

  r.post("/aposentadoria/simular", (req, res) => {
    const entrada = (req.body ?? {}) as Partial<EntradaSimulacao>;
    const problemas = validarEntrada(entrada);
    if (problemas.length) return res.status(400).json({ status: "erro", problemas });
    return res.json(simularAposentadoria(entrada as EntradaSimulacao));
  });

  r.get("/combustivel/ranking", async (req, res) => {
    const produto = q(req.query.produto) ?? "GASOLINA";
    const [agregados, postos] = await Promise.all([
      deps.carregarAgregadosAnp?.() ?? [], deps.carregarPostosAnp?.() ?? undefined]);
    try {
      return res.json(rankingCombustivel(agregados, { produto, uf: q(req.query.uf),
        semanaInicio: q(req.query.semana), limite: Number(req.query.limite) || undefined,
        postos, municipioNomeAnp: q(req.query.municipio) }));
    } catch (e) { return res.status(422).json({ status: "erro", motivo: (e as Error).message }); }
  });

  r.get("/cesta-basica", async (req, res) => {
    const municipio = q(req.query.municipio), uf = q(req.query.uf);
    if (!municipioOk(municipio, uf)) return erroMunicipio(req, res, () => {});
    const [cestas, salarios] = await Promise.all([
      deps.carregarCestas?.() ?? [], deps.carregarSalariosMinimos?.() ?? []]);
    return res.json(consultarCesta(cestas, salarios, { municipioNome: municipio!, uf: uf!, periodo: q(req.query.periodo) }));
  });

  r.get("/escolas", async (req, res) => {
    const municipio = q(req.query.municipio), uf = q(req.query.uf);
    if (!municipioOk(municipio, uf)) return erroMunicipio(req, res, () => {});
    return res.json(consultarEscolas(await (deps.carregarEscolas?.() ?? []), { municipioNome: municipio!, uf: uf! }));
  });

  r.get("/saude", async (req, res) => {
    const municipio = q(req.query.municipio), uf = q(req.query.uf);
    if (!municipioOk(municipio, uf)) return erroMunicipio(req, res, () => {});
    const tipo = q(req.query.tipo);
    return res.json(consultarSaude(await (deps.carregarUnidadesSaude?.() ?? []),
      { municipioNome: municipio!, uf: uf!, tipo: tipo === "ubs" || tipo === "hospital" ? tipo : undefined }));
  });

  return r;
}

export function registerLista2Rodada3Routes(app: Express, deps: Lista2Rodada3Deps = {}): void {
  app.use("/api/lista2/rodada3", createLista2Rodada3Router(deps));
}
