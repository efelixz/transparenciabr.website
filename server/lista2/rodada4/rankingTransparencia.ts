/**
 * Lista 2, item 20 — Ranking de transparência (metodologia aberta).
 *
 * Pontua órgãos/portais por completude, atualização, reutilização e formato.
 * Regra central: pontuação só existe com EVIDÊNCIA coletada em TODOS os
 * critérios. Sem evidência em qualquer critério, o órgão fica
 * "não pontuado" (total = null, posição = null) — nunca zero, porque zero
 * afirmaria "avaliado e péssimo" quando a verdade é "não avaliado".
 *
 * Evidência = descrição do que foi conferido + URL https do que foi
 * conferido + data da coleta. Pontos fora da faixa do critério ou evidência
 * incompleta invalidam a pontuação daquele órgão (com motivos), em vez de
 * serem ajustados por chute.
 *
 * Empate: mesma pontuação = mesma posição (1, 1, 3 — ranking de competição);
 * dentro do empate, ordem alfabética só para exibição estável.
 */
import type { RequestHandler } from "express";
import { dataIsoValida, type Lacuna } from "../../rodada3/fonte";

export type CriterioId = "completude" | "atualizacao" | "reutilizacao" | "formato";

export type Criterio = {
  id: CriterioId;
  nome: string;
  /** Pontos máximos do critério; a soma dos máximos é 100. */
  maximo: number;
  oQueAvalia: string;
  /** Exemplos de evidência aceitável (o que o coletor precisa registrar). */
  evidenciaEsperada: string;
};

export const CRITERIOS_TRANSPARENCIA: Criterio[] = [
  {
    id: "completude",
    nome: "Completude",
    maximo: 35,
    oQueAvalia: "Os conjuntos de dados esperados do órgão estão publicados, com os campos essenciais preenchidos.",
    evidenciaEsperada: "Lista dos conjuntos conferidos, com URL de cada um e o que faltava, na data da coleta.",
  },
  {
    id: "atualizacao",
    nome: "Atualização",
    maximo: 25,
    oQueAvalia: "Os dados estão dentro da periodicidade prometida pelo próprio órgão (diária, mensal etc.).",
    evidenciaEsperada: "Data da última atualização declarada na fonte e a periodicidade prometida, com URL.",
  },
  {
    id: "reutilizacao",
    nome: "Reutilização",
    maximo: 20,
    oQueAvalia: "Licença/termos claros de reuso e acesso sem barreira desnecessária (sem cadastro ou com cadastro simples).",
    evidenciaEsperada: "URL dos termos/licença conferidos e registro de barreiras encontradas no acesso.",
  },
  {
    id: "formato",
    nome: "Formato",
    maximo: 20,
    oQueAvalia: "Dados em formato aberto e legível por máquina (CSV/JSON/API), não só PDF ou imagem.",
    evidenciaEsperada: "Formatos encontrados por conjunto, com URL de exemplo de cada formato.",
  },
];

export type EvidenciaCriterio = {
  /** Pontos atribuídos dentro do máximo do critério, com base na evidência. */
  pontos: number;
  /** O que foi conferido, em texto curto e verificável. */
  descricao: string;
  /** URL https do que foi conferido (página do órgão/portal avaliado). */
  url: string;
  /** Data em que a evidência foi coletada (ISO yyyy-mm-dd). */
  coletadoEm: string;
};

export type OrgaoAvaliado = {
  id: string;
  nome: string;
  /** URL https principal do portal avaliado. */
  url: string;
  evidencias: Partial<Record<CriterioId, EvidenciaCriterio>>;
};

export type ResultadoOrgao = {
  id: string;
  nome: string;
  url: string;
  status: "pontuado" | "nao-pontuado";
  /** null quando não pontuado — nunca 0 por falta de evidência. */
  total: number | null;
  /** Posição (empates dividem a posição); null quando não pontuado. */
  posicao: number | null;
  porCriterio: Array<{
    criterio: CriterioId;
    nome: string;
    maximo: number;
    pontos: number | null;
    evidencia: EvidenciaCriterio | null;
  }>;
  /** Critérios sem evidência válida (vazio quando pontuado). */
  criteriosSemEvidencia: CriterioId[];
  motivos: string[];
};

function urlHttps(valor: unknown): valor is string {
  if (typeof valor !== "string") return false;
  try {
    return new URL(valor).protocol === "https:";
  } catch {
    return false;
  }
}

export function problemasDaEvidencia(criterio: Criterio, evidencia: EvidenciaCriterio | undefined): string[] {
  if (!evidencia) return [`sem evidência coletada em ${criterio.nome}`];
  const p: string[] = [];
  if (!Number.isFinite(evidencia.pontos) || evidencia.pontos < 0 || evidencia.pontos > criterio.maximo) {
    p.push(`pontos de ${criterio.nome} fora da faixa 0–${criterio.maximo}`);
  }
  if (!evidencia.descricao?.trim()) p.push(`evidência de ${criterio.nome} sem descrição do que foi conferido`);
  if (!urlHttps(evidencia.url)) p.push(`evidência de ${criterio.nome} sem URL https do que foi conferido`);
  if (!dataIsoValida(evidencia.coletadoEm)) p.push(`evidência de ${criterio.nome} sem data de coleta ISO válida`);
  return p;
}

export function avaliarOrgao(orgao: OrgaoAvaliado): Omit<ResultadoOrgao, "posicao"> {
  const motivos: string[] = [];
  if (!orgao.id?.trim() || !orgao.nome?.trim()) motivos.push("órgão sem id/nome");
  if (!urlHttps(orgao.url)) motivos.push("órgão sem URL https do portal avaliado");
  const porCriterio = CRITERIOS_TRANSPARENCIA.map((criterio) => {
    const evidencia = orgao.evidencias?.[criterio.id];
    const problemas = problemasDaEvidencia(criterio, evidencia);
    motivos.push(...problemas);
    const valida = problemas.length === 0 && evidencia !== undefined;
    return {
      criterio: criterio.id,
      nome: criterio.nome,
      maximo: criterio.maximo,
      pontos: valida ? evidencia.pontos : null,
      evidencia: valida ? evidencia : null,
    };
  });
  const criteriosSemEvidencia = porCriterio.filter((c) => c.pontos === null).map((c) => c.criterio);
  const pontuado = motivos.length === 0 && criteriosSemEvidencia.length === 0;
  return {
    id: orgao.id,
    nome: orgao.nome,
    url: orgao.url,
    status: pontuado ? "pontuado" : "nao-pontuado",
    total: pontuado ? porCriterio.reduce((soma, c) => soma + (c.pontos ?? 0), 0) : null,
    porCriterio,
    criteriosSemEvidencia,
    motivos,
  };
}

export type RankingTransparencia = {
  metodologia: {
    criterios: Criterio[];
    totalMaximo: number;
    regra: string;
    empate: string;
  };
  /** Pontuados primeiro (posição crescente); não pontuados ao final, alfabéticos. */
  resultados: ResultadoOrgao[];
  lacuna: Lacuna | null;
};

export function montarRanking(orgaos: OrgaoAvaliado[]): RankingTransparencia {
  const avaliados = orgaos.map(avaliarOrgao);
  const pontuados = avaliados
    .filter((o) => o.status === "pontuado")
    .sort((a, b) => (b.total ?? 0) - (a.total ?? 0) || a.nome.localeCompare(b.nome, "pt-BR"));
  const naoPontuados = avaliados
    .filter((o) => o.status === "nao-pontuado")
    .sort((a, b) => a.nome.localeCompare(b.nome, "pt-BR"));

  const resultados: ResultadoOrgao[] = [];
  pontuados.forEach((orgao, indice) => {
    const anterior = pontuados[indice - 1];
    const posicao =
      anterior && anterior.total === orgao.total ? resultados[indice - 1].posicao : indice + 1;
    resultados.push({ ...orgao, posicao });
  });
  for (const orgao of naoPontuados) resultados.push({ ...orgao, posicao: null });

  return {
    metodologia: {
      criterios: CRITERIOS_TRANSPARENCIA,
      totalMaximo: CRITERIOS_TRANSPARENCIA.reduce((soma, c) => soma + c.maximo, 0),
      regra:
        "Pontuação só com evidência coletada (descrição + URL + data) em todos os critérios. Sem evidência em qualquer critério, o órgão é 'não pontuado' — nunca zero.",
      empate: "Mesma pontuação divide a mesma posição (1, 1, 3); dentro do empate, ordem alfabética só para exibição.",
    },
    resultados,
    lacuna:
      orgaos.length === 0
        ? {
            status: "sem-dado",
            motivo:
              "Nenhum órgão foi avaliado ainda: o ranking só aparece depois da coleta de evidências por critério. Nenhuma pontuação é estimada.",
          }
        : null,
  };
}

export function createRankingTransparenciaHandler(
  carregar: () => OrgaoAvaliado[] | Promise<OrgaoAvaliado[]>,
): RequestHandler {
  return async (_req, res, next) => {
    try {
      res.json(montarRanking(await carregar()));
    } catch (error) {
      next(error);
    }
  };
}
