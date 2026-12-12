/**
 * Item 13 — Obras paradas (paralisadas/inacabadas) de fonte oficial.
 *
 * Fontes mapeadas: Painel de Obras Paralisadas do TCU
 * (paineis.tcu.gov.br/obrasparalisadas, citado em documento oficial do TCU
 * conferido em 2026-12-12), Obrasgov.br e ministérios setoriais (FNDE,
 * Ministério da Saúde). Bases diferentes têm critérios diferentes: o registro
 * carrega a fonte e a data-base, e agregados não misturam data-bases.
 *
 * Guardas de código:
 * - data-base obrigatória (posição do dado); tempo parada só com data de
 *   paralisação da fonte E referência explícita — nunca "até hoje" implícito;
 * - "quanto falta" nunca é estimado: ou a fonte publica o valor (com fonte
 *   própria), ou calculamos apenas a diferença previsto−pago quando ambos
 *   vêm da mesma fonte e mesma data-base, rotulada como diferença contábil
 *   na data-base, NÃO como custo para concluir a obra;
 * - situação é a do cadastro oficial, sem juízo de responsabilidade.
 */
import type { RequestHandler } from "express";
import {
  dataIsoValida,
  diasEntre,
  parseDataBr,
  parseNumeroBr,
  problemasDaFonte,
  textoLimpo,
  type FonteOficial,
  type Lacuna,
} from "./fonte";

export type SituacaoObra = "paralisada" | "inacabada";

export type ObraParada = {
  idExterno: string;
  nome: string;
  municipioNome: string;
  uf: string;
  /** Órgão contratante/repassador como na fonte. */
  orgaoContratante: string;
  executor?: string;
  situacao: SituacaoObra;
  /** Posição do dado na fonte (ISO). Obrigatória. */
  dataBase: string;
  dataParalisacao?: string;
  motivoParalisacao?: string;
  valorPrevisto?: number;
  valorPago?: number;
  percentualExecutado?: number;
  /** "Falta" só quando a própria fonte publica, com fonte própria. */
  valorFaltaPublicado?: { valor: number; fonte: FonteOficial };
  fonte: FonteOficial;
};

export function validarObra(o: ObraParada): string[] {
  const p = problemasDaFonte(o.fonte);
  if (!o.idExterno?.trim() || !o.nome?.trim()) p.push("obra sem id/nome");
  if (!o.municipioNome?.trim() || !/^[A-Z]{2}$/.test(o.uf ?? "")) p.push("obra sem município/UF válidos");
  if (!o.orgaoContratante?.trim()) p.push("obra sem órgão contratante/repassador");
  if (!dataIsoValida(o.dataBase)) p.push("obra sem data-base válida");
  if (o.dataParalisacao !== undefined && !dataIsoValida(o.dataParalisacao)) p.push("data de paralisação inválida");
  if (o.dataParalisacao && dataIsoValida(o.dataBase) && o.dataParalisacao > o.dataBase) {
    p.push("data de paralisação posterior à data-base");
  }
  for (const [campo, valor] of [
    ["valorPrevisto", o.valorPrevisto],
    ["valorPago", o.valorPago],
  ] as const) {
    if (valor !== undefined && (!Number.isFinite(valor) || valor < 0)) p.push(`${campo} inválido`);
  }
  if (o.percentualExecutado !== undefined && (o.percentualExecutado < 0 || o.percentualExecutado > 100)) {
    p.push("percentual executado fora de 0–100");
  }
  if (o.valorFaltaPublicado) {
    p.push(...problemasDaFonte(o.valorFaltaPublicado.fonte).map((x) => `valorFaltaPublicado: ${x}`));
    if (!Number.isFinite(o.valorFaltaPublicado.valor) || o.valorFaltaPublicado.valor < 0) {
      p.push("valorFaltaPublicado inválido");
    }
  }
  return p;
}

export type TempoParada =
  | { status: "ok"; dias: number; mesesAproximados: number; de: string; ate: string }
  | Lacuna;

/** Tempo parada até a referência explícita (normalmente a data-base). */
export function tempoParada(o: ObraParada, referencia: string): TempoParada {
  if (!o.dataParalisacao) {
    return { status: "sem-dado", motivo: "A fonte não informa a data de paralisação desta obra; tempo parada não é estimado." };
  }
  const dias = diasEntre(o.dataParalisacao, referencia);
  if (dias === null || dias < 0) {
    return { status: "sem-dado", motivo: "Datas inconsistentes para calcular o tempo de paralisação." };
  }
  return { status: "ok", dias, mesesAproximados: Math.floor(dias / 30), de: o.dataParalisacao, ate: referencia };
}

export type QuantoFalta =
  | { status: "publicado-pela-fonte"; valor: number; fonte: FonteOficial }
  | { status: "diferenca-previsto-pago"; valor: number; dataBase: string; aviso: string }
  | Lacuna;

/**
 * Quanto falta: publicado pela fonte, ou diferença previsto−pago da mesma
 * fonte/data-base (rotulada), ou lacuna. Nunca projeção de custo de conclusão.
 */
export function quantoFalta(o: ObraParada): QuantoFalta {
  if (o.valorFaltaPublicado) {
    return { status: "publicado-pela-fonte", valor: o.valorFaltaPublicado.valor, fonte: o.valorFaltaPublicado.fonte };
  }
  if (o.valorPrevisto !== undefined && o.valorPago !== undefined) {
    return {
      status: "diferenca-previsto-pago",
      valor: o.valorPrevisto - o.valorPago,
      dataBase: o.dataBase,
      aviso:
        "Diferença entre valor previsto e valor pago na data-base. Não é o custo para concluir a obra " +
        "(reajustes, aditivos e deterioração não estão aqui).",
    };
  }
  return {
    status: "sem-dado",
    motivo: "A fonte não publica quanto falta nem traz previsto e pago juntos; não estimamos esse valor.",
  };
}

/**
 * Parser CSV (separador ";") de exportação oficial. Cabeçalhos aceitos em
 * variações comuns; linha inválida é contada como rejeitada, não corrigida.
 */
const COLUNAS: Record<string, keyof ObraParada> = {
  id: "idExterno", codigo: "idExterno", nome: "nome", obra: "nome",
  municipio: "municipioNome", uf: "uf",
  orgao: "orgaoContratante", "orgao contratante": "orgaoContratante", repassador: "orgaoContratante",
  executor: "executor", situacao: "situacao",
  "data base": "dataBase", "data-base": "dataBase",
  "data paralisacao": "dataParalisacao", "paralisada desde": "dataParalisacao",
  motivo: "motivoParalisacao",
  "valor previsto": "valorPrevisto", previsto: "valorPrevisto",
  "valor pago": "valorPago", pago: "valorPago",
  "% executado": "percentualExecutado", "percentual executado": "percentualExecutado",
};

function normalizarCabecalho(h: string): string {
  return h.normalize("NFD").replace(/[\u0300-\u036f]/g, "").toLowerCase().trim();
}

export function parseObrasCsv(
  csv: string,
  fonte: FonteOficial,
): { obras: ObraParada[]; rejeitadas: number } {
  const linhas = csv.split(/\r?\n/).filter((l) => l.trim().length > 0);
  if (linhas.length < 2) return { obras: [], rejeitadas: 0 };
  const cabecalhos = linhas[0].split(";").map((h) => COLUNAS[normalizarCabecalho(h)]);
  const obras: ObraParada[] = [];
  let rejeitadas = 0;
  for (const linha of linhas.slice(1)) {
    const celulas = linha.split(";");
    const bruto: Record<string, string> = {};
    cabecalhos.forEach((campo, i) => {
      if (campo) bruto[campo] = (celulas[i] ?? "").trim();
    });
    const situacaoBruta = normalizarCabecalho(bruto.situacao ?? "");
    const obra: ObraParada = {
      idExterno: bruto.idExterno ?? "",
      nome: textoLimpo(bruto.nome) ?? "",
      municipioNome: textoLimpo(bruto.municipioNome) ?? "",
      uf: (bruto.uf ?? "").toUpperCase(),
      orgaoContratante: textoLimpo(bruto.orgaoContratante) ?? "",
      executor: textoLimpo(bruto.executor) ?? undefined,
      situacao: situacaoBruta.startsWith("inacab") ? "inacabada" : "paralisada",
      dataBase: parseDataBr(bruto.dataBase) ?? "",
      dataParalisacao: parseDataBr(bruto.dataParalisacao) ?? undefined,
      motivoParalisacao: textoLimpo(bruto.motivoParalisacao) ?? undefined,
      valorPrevisto: parseNumeroBr(bruto.valorPrevisto) ?? undefined,
      valorPago: parseNumeroBr(bruto.valorPago) ?? undefined,
      percentualExecutado: parseNumeroBr(bruto.percentualExecutado) ?? undefined,
      fonte,
    };
    if (!situacaoBruta.startsWith("paralis") && !situacaoBruta.startsWith("inacab")) {
      rejeitadas += 1;
      continue;
    }
    if (validarObra(obra).length === 0) obras.push(obra);
    else rejeitadas += 1;
  }
  return { obras, rejeitadas };
}

/** Agregado por data-base: somas de bases diferentes nunca se misturam. */
export function agregarObras(obras: ObraParada[]) {
  const porDataBase = new Map<string, { dataBase: string; total: number; paralisadas: number; inacabadas: number; somaPrevisto: number; comPrevisto: number }>();
  for (const o of obras) {
    const g = porDataBase.get(o.dataBase) ?? {
      dataBase: o.dataBase, total: 0, paralisadas: 0, inacabadas: 0, somaPrevisto: 0, comPrevisto: 0,
    };
    g.total += 1;
    if (o.situacao === "paralisada") g.paralisadas += 1;
    else g.inacabadas += 1;
    if (o.valorPrevisto !== undefined) {
      g.somaPrevisto += o.valorPrevisto;
      g.comPrevisto += 1;
    }
    porDataBase.set(o.dataBase, g);
  }
  return [...porDataBase.values()].sort((a, b) => a.dataBase.localeCompare(b.dataBase));
}

export function montarObras(obras: ObraParada[], filtro: { uf?: string; municipio?: string } = {}) {
  const validas = obras.filter((o) => validarObra(o).length === 0);
  const filtradas = validas.filter(
    (o) =>
      (!filtro.uf || o.uf === filtro.uf.toUpperCase()) &&
      (!filtro.municipio || o.municipioNome.toLowerCase().includes(filtro.municipio.toLowerCase())),
  );
  return {
    obras: filtradas.map((o) => ({
      ...o,
      tempoParada: tempoParada(o, o.dataBase),
      quantoFalta: quantoFalta(o),
    })),
    agregadosPorDataBase: agregarObras(filtradas),
    descartadasInvalidas: obras.length - validas.length,
    nota: "Situação, valores e motivos como publicados pela fonte oficial na data-base indicada. 'Paralisada/inacabada' é situação do cadastro, sem juízo sobre responsabilidade.",
  };
}

export function createObrasParadasHandler(
  carregar: () => ObraParada[] | Promise<ObraParada[]>,
): RequestHandler {
  return async (req, res, next) => {
    try {
      res.json(
        montarObras(await carregar(), {
          uf: typeof req.query.uf === "string" ? req.query.uf : undefined,
          municipio: typeof req.query.municipio === "string" ? req.query.municipio : undefined,
        }),
      );
    } catch (error) {
      next(error);
    }
  };
}
