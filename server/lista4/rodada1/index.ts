/**
 * Lista 4 · Rodada 1 (itens 1–5) — ponto único de integração.
 * O coordenador monta em server/index.ts (arquivo compartilhado, fora desta
 * frente):  import { registerLista4Rodada1Routes } from "./lista4/rodada1";
 *           registerLista4Rodada1Routes(app, { ...loaders });
 * Rotas sob /api/lista4/rodada1 (somente leitura; nada é gravado nem enviado):
 *   GET /rastro?titulo=                       (item 1)
 *   GET /contrato?id=                         (item 2, id PNCP ou nº contrato)
 *   GET /aditivos-alerta?limiar=25            (item 3)
 *   GET /ranking-cidade?municipio=&uf=&ano=   (item 4)
 *   GET /preco-referencia?unidade=&codigo=|descricao=&inicio=&fim=&preco=
 * Sem loaders injetados, toda leitura responde lacuna explícita (nunca dado
 * inventado, nunca zero no lugar de ausência).
 */
import { Router, type Express } from "express";
import { alertasDeAditivos, explicarContrato, type ContratoOficial } from "./contrato";
import { montarRastro, type RegistroEtapa } from "./rastro";
import { rankingEmpresasCidade, type RegistroContratoCidade } from "./rankingCidade";
import { precoDeReferencia, type ItemCompraOficial } from "./precoReferencia";

export * from "./fonte";
export * from "./contrato";
export * from "./rastro";
export * from "./rankingCidade";
export * from "./precoReferencia";

export type Lista4Rodada1Deps = {
  /** Etapas oficiais do rastro (origem/empenho/pagamento/entrega) por título/id. */
  carregarEtapasRastro?: (titulo: string) => RegistroEtapa[] | Promise<RegistroEtapa[]>;
  carregarContrato?: (id: string) => ContratoOficial | null | Promise<ContratoOficial | null>;
  carregarContratos?: () => ContratoOficial[] | Promise<ContratoOficial[]>;
  carregarContratosCidade?: () => RegistroContratoCidade[] | Promise<RegistroContratoCidade[]>;
  carregarItensCompra?: () => ItemCompraOficial[] | Promise<ItemCompraOficial[]>;
};

const q = (v: unknown) => (typeof v === "string" && v.trim() ? v.trim() : undefined);
const num = (v: unknown) => { const s = q(v); return s === undefined ? undefined : Number(s); };

export function createLista4Rodada1Router(deps: Lista4Rodada1Deps = {}): Router {
  const r = Router();

  r.get("/rastro", async (req, res) => {
    const titulo = q(req.query.titulo);
    if (!titulo) return res.status(400).json({ status: "erro", motivo: "Informe titulo (identificação do valor rastreado)." });
    return res.json(montarRastro(titulo, await (deps.carregarEtapasRastro?.(titulo) ?? [])));
  });

  r.get("/contrato", async (req, res) => {
    const id = q(req.query.id);
    if (!id) return res.status(400).json({ status: "erro", motivo: "Informe id (PNCP ou número do contrato)." });
    return res.json(explicarContrato(await (deps.carregarContrato?.(id) ?? null)));
  });

  r.get("/aditivos-alerta", async (req, res) => {
    try {
      return res.json(alertasDeAditivos(await (deps.carregarContratos?.() ?? []),
        { limiarPercentual: num(req.query.limiar) }));
    } catch (e) { return res.status(422).json({ status: "erro", motivo: (e as Error).message }); }
  });

  r.get("/ranking-cidade", async (req, res) => {
    const municipio = q(req.query.municipio), uf = q(req.query.uf), ano = num(req.query.ano);
    if (!municipio || !uf || !/^[A-Za-z]{2}$/.test(uf) || ano === undefined)
      return res.status(400).json({ status: "erro", motivo: "Informe municipio, uf (2 letras) e ano." });
    try {
      return res.json(rankingEmpresasCidade(await (deps.carregarContratosCidade?.() ?? []),
        { municipioNome: municipio, uf, ano, limite: num(req.query.limite) }));
    } catch (e) { return res.status(422).json({ status: "erro", motivo: (e as Error).message }); }
  });

  r.get("/preco-referencia", async (req, res) => {
    const unidade = q(req.query.unidade), inicio = q(req.query.inicio), fim = q(req.query.fim);
    const codigo = q(req.query.codigo), descricao = q(req.query.descricao);
    if (!unidade || !inicio || !fim || (!codigo && !descricao))
      return res.status(400).json({ status: "erro", motivo: "Informe unidade, inicio, fim e codigo ou descricao." });
    try {
      return res.json(precoDeReferencia(await (deps.carregarItensCompra?.() ?? []), {
        codigoCatalogo: codigo, descricaoItem: descricao, unidade,
        periodoInicio: inicio, periodoFim: fim,
        precoComparado: num(req.query.preco), amostraMinima: num(req.query.amostraMinima),
      }));
    } catch (e) { return res.status(422).json({ status: "erro", motivo: (e as Error).message }); }
  });

  return r;
}

export function registerLista4Rodada1Routes(app: Express, deps: Lista4Rodada1Deps = {}): void {
  app.use("/api/lista4/rodada1", createLista4Rodada1Router(deps));
}
