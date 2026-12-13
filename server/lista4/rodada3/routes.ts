/**
 * Lista 4 · Rodada 3 — rotas prontas para o coordenador montar:
 *
 *   import { registerLista4Rodada3Routes } from "./lista4/rodada3/routes";
 *   registerLista4Rodada3Routes(app);            // sem providers: lacuna explícita
 *   registerLista4Rodada3Routes(app, providers); // com loaders reais pós-deploy
 *
 * Sem provider, leitura devolve estrutura com lacuna nomeada — nunca dado
 * inventado. Providers devolvem registros crus já coletados de fonte oficial;
 * a validação (ano/unidade/definição/fonte) roda aqui, no núcleo puro.
 * Nenhuma escrita, nenhum envio externo.
 *
 * Query comum: ibge (7 dígitos), nome, uf, ano. Educacao: + etapa, rede.
 * Orcamento: + bimestre (1–6).
 */
import { Router, type Express, type Request, type Response } from "express";
import { ibgeValido, type IndicadorOficial, type MunicipioRef } from "./fonte";
import { montarOrcamentoCidade, type EntradaOrcamentoCidade } from "./orcamentoCidade";
import { montarSaudeCidade } from "./saudeCidade";
import {
  montarEducacaoCidade, type EtapaEducacao, type RedeEducacao, type RegistroEducacaoCidade,
} from "./educacaoCidade";
import { montarSegurancaCidade, type OcorrenciaOficial } from "./segurancaCidade";
import { montarSaneamentoCidade } from "./saneamentoCidade";

export interface Lista4Rodada3Providers {
  /** Loader Siconfi/RREO (Anexos 01 e 02) já coletado; null = sem dado. */
  orcamento?: (c: { municipio: MunicipioRef; ano: number; bimestre: number }) =>
    Promise<Omit<EntradaOrcamentoCidade, "ente" | "ano" | "bimestre"> | null>;
  saude?: (c: { municipio: MunicipioRef; ano: number }) => Promise<IndicadorOficial[]>;
  educacao?: (c: { municipio: MunicipioRef; ano: number; etapa: EtapaEducacao; rede: RedeEducacao }) =>
    Promise<RegistroEducacaoCidade[]>;
  seguranca?: (c: { municipio: MunicipioRef; ano: number }) => Promise<OcorrenciaOficial[]>;
  saneamento?: (c: { municipio: MunicipioRef; ano: number }) => Promise<IndicadorOficial[]>;
}

const ETAPAS: EtapaEducacao[] = [
  "anos-iniciais-fundamental", "anos-finais-fundamental", "ensino-medio",
  "educacao-infantil", "ensino-fundamental", "eja",
];
const REDES: RedeEducacao[] = ["municipal", "estadual", "federal", "privada", "publica", "total"];

const FONTES_ORIENTACAO = {
  orcamento: [{ rotulo: "Tesouro Nacional — Siconfi (RREO)", url: "https://apidatalake.tesouro.gov.br/docs/siconfi/" }],
  saude: [{ rotulo: "Ministério da Saúde/DATASUS", url: "https://datasus.saude.gov.br/" }],
  educacao: [{ rotulo: "INEP — IDEB e Censo Escolar", url: "https://www.gov.br/inep/pt-br" }],
  seguranca: [{ rotulo: "Ministério da Justiça e Segurança Pública (gov.br)", url: "https://www.gov.br/mj/pt-br" }],
  saneamento: [{ rotulo: "SNIS/SINISA — Ministério das Cidades", url: "https://www.gov.br/cidades/pt-br" }],
} as const;

function consultaBase(req: Request): { municipio: MunicipioRef; ano: number } | { erro: string } {
  const ibge = typeof req.query.ibge === "string" ? req.query.ibge : "";
  const nome = typeof req.query.nome === "string" ? req.query.nome.trim() : "";
  const uf = typeof req.query.uf === "string" ? req.query.uf.toUpperCase() : "";
  const ano = Number(req.query.ano);
  if (!ibgeValido(ibge)) return { erro: "Parâmetro ibge (código IBGE de 7 dígitos) é obrigatório." };
  if (!nome || !/^[A-Z]{2}$/.test(uf)) return { erro: "Parâmetros nome e uf do município são obrigatórios." };
  if (!Number.isInteger(ano) || ano < 2000 || ano > 2100) return { erro: "Parâmetro ano inválido." };
  return { municipio: { codigoIbge: ibge, nome, uf }, ano };
}

const lacunaSemLoader = (item: string, municipio: MunicipioRef, ano: number) => ({
  status: "lacuna" as const,
  municipio, ano,
  lacunas: [{
    status: "indisponivel" as const,
    motivo: `${item} ainda não ligado a loader oficial nesta base para ${municipio.nome}/${municipio.uf} em ${ano}; nenhum valor é exibido sem fonte oficial importada — lacuna, não zero.`,
  }],
  orientacaoFontes: FONTES_ORIENTACAO,
});

export function createLista4Rodada3Router(providers: Lista4Rodada3Providers = {}): Router {
  const router = Router();

  // Item 11 — orçamento da cidade (Siconfi/RREO)
  router.get("/lista4/rodada3/orcamento", async (req: Request, res: Response) => {
    const c = consultaBase(req);
    if ("erro" in c) { res.status(400).json({ erro: c.erro }); return; }
    const bimestre = Number(req.query.bimestre ?? 6);
    if (!Number.isInteger(bimestre) || bimestre < 1 || bimestre > 6) {
      res.status(400).json({ erro: "Parâmetro bimestre deve estar entre 1 e 6." }); return;
    }
    try {
      const dados = providers.orcamento
        ? await providers.orcamento({ municipio: c.municipio, ano: c.ano, bimestre }) : null;
      if (!dados) { res.json(lacunaSemLoader("Orçamento da cidade (Siconfi/RREO)", c.municipio, c.ano)); return; }
      res.json(montarOrcamentoCidade({ ...dados, ente: c.municipio, ano: c.ano, bimestre }));
    } catch (erro) {
      res.status(400).json({ erro: erro instanceof Error ? erro.message : "orçamento recusado" });
    }
  });

  // Item 12 — saúde da cidade
  router.get("/lista4/rodada3/saude", async (req: Request, res: Response) => {
    const c = consultaBase(req);
    if ("erro" in c) { res.status(400).json({ erro: c.erro }); return; }
    const valores = providers.saude ? await providers.saude(c) : [];
    res.json({ ...montarSaudeCidade(valores, c), orientacaoFontes: FONTES_ORIENTACAO.saude });
  });

  // Item 13 — educação da cidade (IDEB bianual, sem interpolação)
  router.get("/lista4/rodada3/educacao", async (req: Request, res: Response) => {
    const c = consultaBase(req);
    if ("erro" in c) { res.status(400).json({ erro: c.erro }); return; }
    const etapa = typeof req.query.etapa === "string" ? req.query.etapa : "anos-iniciais-fundamental";
    const rede = typeof req.query.rede === "string" ? req.query.rede : "municipal";
    if (!ETAPAS.includes(etapa as EtapaEducacao) || !REDES.includes(rede as RedeEducacao)) {
      res.status(400).json({ erro: `etapa deve ser uma de ${ETAPAS.join(", ")}; rede uma de ${REDES.join(", ")}.` });
      return;
    }
    const consulta = { ...c, etapa: etapa as EtapaEducacao, rede: rede as RedeEducacao };
    const registros = providers.educacao ? await providers.educacao(consulta) : [];
    res.json({ ...montarEducacaoCidade(registros, consulta), orientacaoFontes: FONTES_ORIENTACAO.educacao });
  });

  // Item 14 — segurança da cidade (sem ranking)
  router.get("/lista4/rodada3/seguranca", async (req: Request, res: Response) => {
    const c = consultaBase(req);
    if ("erro" in c) { res.status(400).json({ erro: c.erro }); return; }
    const registros = providers.seguranca ? await providers.seguranca(c) : [];
    res.json({ ...montarSegurancaCidade(registros, c), orientacaoFontes: FONTES_ORIENTACAO.seguranca });
  });

  // Item 15 — saneamento e água
  router.get("/lista4/rodada3/saneamento", async (req: Request, res: Response) => {
    const c = consultaBase(req);
    if ("erro" in c) { res.status(400).json({ erro: c.erro }); return; }
    const valores = providers.saneamento ? await providers.saneamento(c) : [];
    res.json({ ...montarSaneamentoCidade(valores, c), orientacaoFontes: FONTES_ORIENTACAO.saneamento });
  });

  return router;
}

export function registerLista4Rodada3Routes(app: Express, providers: Lista4Rodada3Providers = {}): void {
  app.use("/api", createLista4Rodada3Router(providers));
}
