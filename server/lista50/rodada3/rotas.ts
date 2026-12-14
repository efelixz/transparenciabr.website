/**
 * Rotas exportáveis da Lista 50 · Rodada 3 (itens 21–30). O coordenador
 * monta em server/index.ts (arquivo compartilhado, fora desta frente):
 *
 *   import { registerLista50Rodada3Routes } from "./lista50/rodada3";
 *   registerLista50Rodada3Routes(app); // loaders reais padrão
 *
 * Somente leitura; nenhum envio externo além das leituras oficiais dos
 * loaders padrão (Siconfi) e do banco próprio. Query comum:
 * ibge (7 dígitos), nome, uf, ano. Sem loader de uma seção, ela responde
 * lacuna nomeada — nunca dado de outra cidade, nunca zero.
 */
import { Router, type Express, type Request, type Response } from "express";
import { ibgeValido, type MunicipioRef } from "../../lista4/rodada3/fonte";
import { ANP_PRODUTOS } from "../../local/combustivelRota";
import { montarPaginaMunicipio, montarRankingLigado, montarRastroLigado, montarAditivosLigado, montarPrecoLigado } from "./paginaMunicipio";
import { montarOrcamentoLigado } from "./orcamentoLigado";
import { montarCombustivelLigado, montarTransporteLigado } from "./combustivelTransporte";
import { montarIndicadoresLigados, montarComparacaoLigada } from "./indicadoresLigados";
import { criarLoadersPadrao } from "./loadersPadrao";
import type { ConsultaCidade, LoadersRodada3, Secao } from "./tipos";

const q = (req: Request, nome: string) => {
  const v = req.query[nome];
  return typeof v === "string" && v.trim() ? v.trim() : undefined;
};
const num = (req: Request, nome: string) => {
  const s = q(req, nome);
  return s === undefined ? undefined : Number(s);
};

function consultaCidade(req: Request): ConsultaCidade | { erro: string } {
  const ibge = q(req, "ibge") ?? "";
  const nome = q(req, "nome") ?? "";
  const uf = (q(req, "uf") ?? "").toUpperCase();
  const ano = num(req, "ano");
  if (!ibgeValido(ibge)) return { erro: "Parâmetro ibge (código IBGE de 7 dígitos) é obrigatório." };
  if (!nome || !/^[A-Z]{2}$/.test(uf)) return { erro: "Parâmetros nome e uf do município são obrigatórios." };
  if (ano === undefined || !Number.isInteger(ano) || ano < 2000 || ano > 2100) return { erro: "Parâmetro ano inválido." };
  return { municipio: { codigoIbge: ibge, nome, uf }, ano };
}

async function responder<T>(res: Response, fn: () => Promise<Secao<T>>): Promise<void> {
  try {
    res.json(await fn());
  } catch (erro) {
    // Falha de loader numa rota individual: indisponível honesto, não 500
    // mudo nem número inventado. Validação de parâmetro continua 400/422.
    res.json({
      status: "indisponivel",
      dados: null,
      lacunas: [{
        status: "indisponivel",
        motivo: `Seção indisponível nesta consulta (${erro instanceof Error ? erro.message : "erro inesperado"}); nenhum valor foi estimado no lugar.`,
      }],
    });
  }
}

export function createLista50Rodada3Router(loaders: LoadersRodada3 = criarLoadersPadrao()): Router {
  const r = Router();

  // Item 21 — página do município (todas as seções, erro isolado por seção)
  r.get("/municipio", async (req, res) => {
    const c = consultaCidade(req);
    if ("erro" in c) return res.status(400).json({ erro: c.erro });
    const bimestre = num(req, "bimestre") ?? 6;
    if (!Number.isInteger(bimestre) || bimestre < 1 || bimestre > 6)
      return res.status(400).json({ erro: "Parâmetro bimestre deve estar entre 1 e 6." });
    const produto = (q(req, "produto") ?? "GASOLINA").toUpperCase();
    if (!(ANP_PRODUTOS as readonly string[]).includes(produto))
      return res.status(400).json({ erro: `produto deve ser um de ${ANP_PRODUTOS.join(", ")}.` });
    try {
      res.json(await montarPaginaMunicipio(
        { ...c, bimestre, produtoCombustivel: produto, limiarAditivos: num(req, "limiarAditivos") }, loaders));
    } catch (erro) {
      res.status(422).json({ erro: erro instanceof Error ? erro.message : "consulta recusada" });
    }
  });

  // Item 22 — orçamento ligado
  r.get("/orcamento", async (req, res) => {
    const c = consultaCidade(req);
    if ("erro" in c) return res.status(400).json({ erro: c.erro });
    const bimestre = num(req, "bimestre") ?? 6;
    if (!Number.isInteger(bimestre) || bimestre < 1 || bimestre > 6)
      return res.status(400).json({ erro: "Parâmetro bimestre deve estar entre 1 e 6." });
    await responder(res, () => montarOrcamentoLigado({ ...c, bimestre }, loaders));
  });

  // Item 23 — contratos da cidade (ranking PNCP)
  r.get("/contratos-ranking", async (req, res) => {
    const c = consultaCidade(req);
    if ("erro" in c) return res.status(400).json({ erro: c.erro });
    await responder(res, () => montarRankingLigado({ ...c, limite: num(req, "limite") }, loaders));
  });

  // Item 24 — rastro do real ligado
  r.get("/rastro", async (req, res) => {
    const titulo = q(req, "titulo");
    if (!titulo) return res.status(400).json({ erro: "Informe titulo (id PNCP ou identificação do valor rastreado)." });
    await responder(res, () => montarRastroLigado(titulo, loaders));
  });

  // Item 25 — aditivos alerta ligado
  r.get("/aditivos-alerta", async (req, res) => {
    const c = consultaCidade(req);
    if ("erro" in c) return res.status(400).json({ erro: c.erro });
    try {
      res.json(await montarAditivosLigado({ ...c, limiarPercentual: num(req, "limiar") }, loaders));
    } catch (erro) {
      res.status(422).json({ erro: erro instanceof Error ? erro.message : "limiar inválido" });
    }
  });

  // Item 26 — preço de referência ligado
  r.get("/preco-referencia", async (req, res) => {
    const c = consultaCidade(req);
    if ("erro" in c) return res.status(400).json({ erro: c.erro });
    const unidade = q(req, "unidade"), inicio = q(req, "inicio"), fim = q(req, "fim");
    const codigo = q(req, "codigo"), descricao = q(req, "descricao");
    if (!unidade || !inicio || !fim || (!codigo && !descricao))
      return res.status(400).json({ erro: "Informe unidade, inicio, fim e codigo ou descricao." });
    try {
      res.json(await montarPrecoLigado({
        ...c, unidade, periodoInicio: inicio, periodoFim: fim,
        codigoCatalogo: codigo, descricaoItem: descricao,
        precoComparado: num(req, "preco"), amostraMinima: num(req, "amostraMinima"),
      }, loaders));
    } catch (erro) {
      res.status(422).json({ erro: erro instanceof Error ? erro.message : "consulta recusada" });
    }
  });

  // Item 27 — combustível ANP ligado
  r.get("/combustivel", async (req, res) => {
    const c = consultaCidade(req);
    if ("erro" in c) return res.status(400).json({ erro: c.erro });
    const produto = (q(req, "produto") ?? "GASOLINA").toUpperCase();
    if (!(ANP_PRODUTOS as readonly string[]).includes(produto))
      return res.status(400).json({ erro: `produto deve ser um de ${ANP_PRODUTOS.join(", ")}.` });
    await responder(res, () => montarCombustivelLigado(c.municipio, produto, loaders));
  });

  // Item 28 — transporte da cidade (lacuna honesta fora do piloto)
  r.get("/transporte", async (req, res) => {
    const c = consultaCidade(req);
    if ("erro" in c) return res.status(400).json({ erro: c.erro });
    res.json(montarTransporteLigado(c.municipio, loaders.transporteRegistros));
  });

  // Item 29 — indicadores da cidade ligados
  r.get("/indicadores", async (req, res) => {
    const c = consultaCidade(req);
    if ("erro" in c) return res.status(400).json({ erro: c.erro });
    await responder(res, () => montarIndicadoresLigados(c, loaders));
  });

  // Item 30 — comparação de cidades ligada
  // cidades=3550308:São Paulo:SP,3509502:Campinas:SP
  r.get("/comparacao", async (req, res) => {
    const indicadorId = q(req, "indicador");
    const ano = num(req, "ano");
    const cidadesRaw = q(req, "cidades") ?? "";
    if (!indicadorId || ano === undefined || !Number.isInteger(ano))
      return res.status(400).json({ erro: "Informe indicador, ano e cidades." });
    const municipios: MunicipioRef[] = [];
    for (const parte of cidadesRaw.split(",").map((s) => s.trim()).filter(Boolean)) {
      const [ibge, nome, uf] = parte.split(":").map((s) => s?.trim());
      if (!ibgeValido(ibge ?? "") || !nome || !/^[A-Za-z]{2}$/.test(uf ?? ""))
        return res.status(400).json({ erro: "cidades deve ser lista ibge:nome:uf separada por vírgula." });
      municipios.push({ codigoIbge: ibge, nome, uf: uf.toUpperCase() });
    }
    await responder(res, () => montarComparacaoLigada({ indicadorId, ano, municipios }, loaders));
  });

  return r;
}

export function registerLista50Rodada3Routes(app: Express, loaders?: LoadersRodada3): void {
  app.use("/api/lista50/rodada3", createLista50Rodada3Router(loaders));
}
