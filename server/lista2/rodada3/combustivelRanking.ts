/**
 * Item 12 — Combustível mais barato, sobre os agregados ANP existentes
 * (server/local/anpPrecos.ts + combustivelRepositorio.ts; ver
 * docs/ANP_COMBUSTIVEL.md). Ranking só dentro do mesmo produto/unidade/
 * semana; diferença sempre contra a média ponderada pelas coletas da MESMA
 * semana. Sem geolocalização: o recorte é município/UF escolhidos.
 * Posto só aparece quando o CSV da fonte traz a coluna de revenda
 * (parseAnpCsvPostos); agregado municipal sozinho nunca vira "posto".
 * CNPJ da revenda é descartado de propósito (dado desnecessário aqui).
 */
import { ANP_SHPC_FONTE, parseAnpCsv, type AnpPrecoMunicipio } from "../../local/anpPrecos";
import type { Lacuna } from "./fonte";

export const AMOSTRA_PEQUENA_COLETAS = 5;

export type AgregadoMunicipio = AnpPrecoMunicipio & { municipioIbgeId?: number };
export type PostoAnp = {
  nome: string; bairro: string | null; bandeira: string | null;
  uf: string; municipioNomeAnp: string; produto: string; unidade: string;
  dataColeta: string; preco: number;
};

/** Extrai postos do CSV bruto da ANP; sem coluna Revenda, devolve lacuna. */
export function parseAnpCsvPostos(csv: string): { postos: PostoAnp[]; lacuna: Lacuna | null } {
  const linhasBase = parseAnpCsv(csv).linhas; // valida cabeçalho/formato
  const registros = csv.replace(/^﻿/, "").split(/\r?\n/).filter((l) => l.trim() !== "");
  const cab = registros[0].split(";").map((c) => c.trim());
  const idx = new Map(cab.map((c, i) => [c, i]));
  if (!idx.has("Revenda")) {
    return { postos: [], lacuna: { status: "indisponivel", motivo: "O arquivo da fonte não traz a revenda (posto); só o agregado por município pode ser exibido." } };
  }
  const campo = (p: string[], c: string) => (idx.has(c) ? p[idx.get(c)!]?.trim() || "" : "");
  const postos: PostoAnp[] = [];
  // Alinha com as linhas válidas do parse base por ordem de registro válido:
  // reparse simples reutilizando os mesmos critérios de preço/data via base.
  let base = 0;
  for (const registro of registros.slice(1)) {
    const p = registro.split(";");
    const precoTxt = campo(p, "Valor de Venda").replace(/\./g, "").replace(",", ".");
    const preco = Number(precoTxt);
    // Consome a linha-base de todo registro aceito pelo parse, tenha ou não
    // revenda — senão o alinhamento desloca e posto ganha preço de outro.
    const aceito = Number.isFinite(preco) && preco > 0 && /^[A-Z]{2}$/.test(campo(p, "Estado - Sigla").toUpperCase()) &&
      campo(p, "Municipio") !== "" && campo(p, "Produto") !== "" && campo(p, "Unidade de Medida") !== "" &&
      /^\d{2}\/\d{2}\/\d{4}$/.test(campo(p, "Data da Coleta"));
    const linha = aceito ? linhasBase[base++] : undefined;
    if (!linha || !campo(p, "Revenda") || Math.abs(linha.valorVenda - preco) > 1e-9) continue;
    postos.push({ nome: campo(p, "Revenda"), bairro: campo(p, "Bairro") || null,
      bandeira: campo(p, "Bandeira") || null, uf: linha.uf, municipioNomeAnp: linha.municipioNomeAnp,
      produto: linha.produto, unidade: linha.unidade, dataColeta: linha.dataColeta, preco });
  }
  return { postos, lacuna: postos.length ? null : { status: "sem-dado", motivo: "Nenhuma revenda válida no arquivo da fonte." } };
}

export type LinhaRankingMunicipio = {
  municipioNomeAnp: string; municipioIbgeId: number | null; uf: string;
  precoMedio: number; precoMinimo: number; precoMaximo: number; coletas: number;
  primeiraColeta: string; ultimaColeta: string;
  diferencaParaMediaSemana: number; diferencaPercentual: number;
  amostraPequena: boolean;
};

export type ResultadoRanking = {
  status: "ok" | "sem-dados";
  produto: string; unidade: string | null; semanaInicio: string | null;
  mediaSemanaPonderada: number | null; coletasSemana: number;
  ranking: LinhaRankingMunicipio[];
  postos: (PostoAnp & { diferencaParaMediaMunicipio: number | null })[] | null;
  lacunas: Lacuna[];
  fonte: { nome: string; url: string };
  nota: string;
};

const arred4 = (n: number) => Math.round(n * 10000) / 10000;

export function rankingCombustivel(
  agregados: AgregadoMunicipio[],
  opcoes: { produto: string; uf?: string; semanaInicio?: string; limite?: number;
            postos?: PostoAnp[]; municipioNomeAnp?: string },
): ResultadoRanking {
  const produto = opcoes.produto.toUpperCase();
  const base = { produto, fonte: { nome: ANP_SHPC_FONTE.nome, url: ANP_SHPC_FONTE.pagina },
    nota: "Pesquisa por amostra de revendas da ANP, não censo: média é da amostra da semana e o nº de coletas acompanha cada valor. Amostra pequena (<5 coletas) é rotulada e não deve ser lida como preço da cidade." };
  const doProduto = agregados.filter((a) => a.produto === produto && (!opcoes.uf || a.uf === opcoes.uf.toUpperCase()));
  if (!doProduto.length) {
    return { ...base, status: "sem-dados", unidade: null, semanaInicio: null, mediaSemanaPonderada: null,
      coletasSemana: 0, ranking: [], postos: null,
      lacunas: [{ status: "sem-dado", motivo: "Nenhum agregado ANP importado para este produto/recorte; nada é estimado." }] };
  }
  const semana = opcoes.semanaInicio ?? doProduto.map((a) => a.semanaInicio).sort().slice(-1)[0];
  const daSemana = doProduto.filter((a) => a.semanaInicio === semana);
  const unidades = [...new Set(daSemana.map((a) => a.unidade))];
  if (unidades.length > 1) throw new Error(`Unidades distintas na mesma semana (${unidades.join(", ")}): ranking recusado para não comparar grandezas diferentes.`);
  const coletas = daSemana.reduce((s, a) => s + a.coletas, 0);
  const media = daSemana.reduce((s, a) => s + a.precoMedio * a.coletas, 0) / coletas;
  const ranking = [...daSemana].sort((a, b) => a.precoMedio - b.precoMedio)
    .slice(0, Math.min(Math.max(opcoes.limite ?? 20, 1), 100))
    .map((a) => ({ municipioNomeAnp: a.municipioNomeAnp, municipioIbgeId: a.municipioIbgeId ?? null, uf: a.uf,
      precoMedio: arred4(a.precoMedio), precoMinimo: a.precoMinimo, precoMaximo: a.precoMaximo, coletas: a.coletas,
      primeiraColeta: a.primeiraColeta, ultimaColeta: a.ultimaColeta,
      diferencaParaMediaSemana: arred4(a.precoMedio - media),
      diferencaPercentual: arred4(((a.precoMedio - media) / media) * 100),
      amostraPequena: a.coletas < AMOSTRA_PEQUENA_COLETAS }));

  const lacunas: Lacuna[] = [];
  let postos: ResultadoRanking["postos"] = null;
  if (opcoes.postos && opcoes.municipioNomeAnp) {
    const muni = daSemana.find((a) => a.municipioNomeAnp.toUpperCase() === opcoes.municipioNomeAnp!.toUpperCase());
    const doMuni = opcoes.postos.filter((p) => p.produto === produto && p.unidade === unidades[0] &&
      p.municipioNomeAnp.toUpperCase() === opcoes.municipioNomeAnp!.toUpperCase() &&
      (!opcoes.uf || p.uf === opcoes.uf.toUpperCase()));
    postos = [...doMuni].sort((a, b) => a.preco - b.preco)
      .map((p) => ({ ...p, diferencaParaMediaMunicipio: muni ? arred4(p.preco - muni.precoMedio) : null }));
    if (!postos.length) lacunas.push({ status: "sem-dado", motivo: "A fonte não entregou posto neste município/semana; exibido só o agregado municipal." });
  } else {
    lacunas.push({ status: "indisponivel", motivo: "Ranking por posto exige o CSV com revenda importado e um município escolhido; sem isso, só municípios." });
  }
  return { ...base, status: "ok", unidade: unidades[0], semanaInicio: semana,
    mediaSemanaPonderada: arred4(media), coletasSemana: coletas, ranking, postos, lacunas };
}
