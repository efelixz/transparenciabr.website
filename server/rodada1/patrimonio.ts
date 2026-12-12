import type { AssetSummary } from "../postgres/tseAssets";

/**
 * Rodada 1 · item 4 — Evolução do patrimônio declarado.
 *
 * Entrada: o modelo já existente de bens do TSE
 * (server/postgres/tseAssets.ts · AssetSummary, um por eleição) e/ou os
 * totais de politician_assets lidos por tseFichaSections.ts. Função pura:
 * não busca dado, não completa ano ausente.
 *
 * Limitações que viajam com o número (nunca separar):
 * - É valor DECLARADO pelo candidato ao TSE na candidatura, não avaliação
 *   de mercado, não patrimônio atual e não prova de origem dos recursos.
 * - Variação entre eleições mistura compra/venda, reavaliação declarada,
 *   herança, dívida paga etc. Não atribuímos causa.
 * - Sem índice oficial de inflação injetado (ex.: IPCA/IBGE com fonte),
 *   a variação é nominal e dizemos isso. Com índice, mostramos também a
 *   variação real e a fórmula.
 * - Eleição sem importação/candidatura não aparece e não significa zero.
 */

export interface PatrimonioEntrada {
  electionYear: number;
  totalCents: number;
  itemCount?: number | null;
  byType?: AssetSummary["byType"];
  sourceUrl?: string | null;
  sourceGeneratedAt?: string | null;
}

export interface IndiceInflacaoOficial {
  nome: string; // ex.: "IPCA (IBGE)"
  fonteUrl: string; // https oficial
  /** Número-índice acumulado por ano (mesma base para todos os anos). */
  valoresPorAno: Record<number, number>;
}

export interface PatrimonioPonto {
  anoEleicao: number;
  totalDeclaradoCents: number;
  itemCount: number | null;
  porTipo: Array<{ type: string; itemCount: number; totalCents: number }>;
  sourceUrl: string | null;
  /** Variação vs. declaração importada anterior (null no primeiro ponto). */
  variacaoAbsolutaCents: number | null;
  /** null quando o total anterior é zero (percentual não definido). */
  variacaoPercentualNominal: number | null;
  /** Só com índice oficial cobrindo os dois anos. */
  variacaoPercentualReal: number | null;
  anosDesdeDeclaracaoAnterior: number | null;
  conflito: boolean;
}

export interface PatrimonioSerie {
  pontos: PatrimonioPonto[];
  primeiroAno: number | null;
  ultimoAno: number | null;
  variacaoTotalAbsolutaCents: number | null;
  variacaoTotalPercentualNominal: number | null;
  variacaoTotalPercentualReal: number | null;
  limitacoes: string[];
  lacunas: string[];
}

const percentual = (atual: number, anterior: number): number | null =>
  anterior === 0 ? null : Math.round(((atual - anterior) / Math.abs(anterior)) * 1000) / 10;

function indiceValido(indice: IndiceInflacaoOficial | undefined, ano: number): number | null {
  if (!indice) return null;
  if (!/^https:\/\//.test(indice.fonteUrl)) return null;
  const valor = indice.valoresPorAno[ano];
  return typeof valor === "number" && Number.isFinite(valor) && valor > 0 ? valor : null;
}

export function buildPatrimonioSerie(
  entradas: PatrimonioEntrada[],
  opcoes: { indiceInflacao?: IndiceInflacaoOficial } = {},
): PatrimonioSerie {
  const limitacoes = [
    "Valores declarados pelo candidato ao TSE em cada candidatura; não são avaliação de mercado nem patrimônio atual.",
    "A variação entre declarações não tem causa atribuída aqui: pode refletir compra, venda, reavaliação declarada, herança ou pagamento de dívida.",
  ];
  const lacunas: string[] = [];

  // Um ponto por eleição. Duplicata idêntica é deduplicada; duplicata com
  // total divergente vira conflito explícito e sai do cálculo de variação.
  const porAno = new Map<number, PatrimonioEntrada[]>();
  for (const entrada of entradas) {
    if (!Number.isInteger(entrada.electionYear) || !Number.isSafeInteger(entrada.totalCents)) continue;
    const lista = porAno.get(entrada.electionYear) ?? [];
    lista.push(entrada);
    porAno.set(entrada.electionYear, lista);
  }

  const anos = [...porAno.keys()].sort((a, b) => a - b);
  const pontos: PatrimonioPonto[] = [];
  let anterior: PatrimonioPonto | null = null;

  for (const ano of anos) {
    const lista = porAno.get(ano)!;
    const totais = new Set(lista.map((item) => item.totalCents));
    const conflito = totais.size > 1;
    if (conflito) {
      lacunas.push(
        `Eleição de ${ano} tem totais declarados divergentes na base (${[...totais].length} valores); variação envolvendo esse ano não é calculada até a reconciliação.`,
      );
    }
    const base = lista[0];
    const ponto: PatrimonioPonto = {
      anoEleicao: ano,
      totalDeclaradoCents: base.totalCents,
      itemCount: base.itemCount ?? null,
      porTipo: base.byType ?? [],
      sourceUrl: base.sourceUrl ?? null,
      variacaoAbsolutaCents: null,
      variacaoPercentualNominal: null,
      variacaoPercentualReal: null,
      anosDesdeDeclaracaoAnterior: null,
      conflito,
    };
    if (anterior && !conflito && !anterior.conflito) {
      ponto.variacaoAbsolutaCents = ponto.totalDeclaradoCents - anterior.totalDeclaradoCents;
      ponto.variacaoPercentualNominal = percentual(ponto.totalDeclaradoCents, anterior.totalDeclaradoCents);
      if (ponto.variacaoPercentualNominal === null) {
        lacunas.push(`Variação percentual de ${ano} não definida porque o total declarado anterior é zero.`);
      }
      ponto.anosDesdeDeclaracaoAnterior = ano - anterior.anoEleicao;
      const indiceAtual = indiceValido(opcoes.indiceInflacao, ano);
      const indiceAnterior = indiceValido(opcoes.indiceInflacao, anterior.anoEleicao);
      if (indiceAtual !== null && indiceAnterior !== null && anterior.totalDeclaradoCents !== 0) {
        // Total anterior corrigido para preços do ano atual:
        // anterior * (índiceAtual / índiceAnterior).
        const anteriorCorrigido = anterior.totalDeclaradoCents * (indiceAtual / indiceAnterior);
        ponto.variacaoPercentualReal =
          Math.round(((ponto.totalDeclaradoCents - anteriorCorrigido) / Math.abs(anteriorCorrigido)) * 1000) / 10;
      }
    }
    pontos.push(ponto);
    anterior = ponto;
  }

  const primeiro = pontos.find((p) => !p.conflito) ?? null;
  const ultimo = [...pontos].reverse().find((p) => !p.conflito) ?? null;
  const temReal = pontos.some((p) => p.variacaoPercentualReal !== null);
  if (pontos.length > 1 && !temReal) {
    limitacoes.push(
      "Variações nominais, sem ajuste pela inflação: nenhum índice oficial (ex.: IPCA/IBGE) foi fornecido para os anos da série.",
    );
  } else if (temReal && opcoes.indiceInflacao) {
    limitacoes.push(
      `Variação real calculada com ${opcoes.indiceInflacao.nome}: total anterior corrigido por índice do ano atual ÷ índice do ano anterior. Fonte: ${opcoes.indiceInflacao.fonteUrl}`,
    );
  }
  if (pontos.length === 1) {
    lacunas.push("Só uma eleição importada: não há evolução para mostrar, apenas o total declarado nela.");
  }
  if (!pontos.length) {
    lacunas.push("Nenhuma declaração de bens do TSE importada para este perfil; ausência de dado não significa patrimônio zero.");
  }
  if (pontos.some((p) => p.itemCount === null)) {
    lacunas.push("Alguns anos têm só o total importado, sem detalhamento por item/tipo de bem.");
  }

  let variacaoTotalReal: number | null = null;
  if (primeiro && ultimo && primeiro !== ultimo) {
    const iPrimeiro = indiceValido(opcoes.indiceInflacao, primeiro.anoEleicao);
    const iUltimo = indiceValido(opcoes.indiceInflacao, ultimo.anoEleicao);
    if (iPrimeiro !== null && iUltimo !== null && primeiro.totalDeclaradoCents !== 0) {
      const corrigido = primeiro.totalDeclaradoCents * (iUltimo / iPrimeiro);
      variacaoTotalReal =
        Math.round(((ultimo.totalDeclaradoCents - corrigido) / Math.abs(corrigido)) * 1000) / 10;
    }
  }

  return {
    pontos,
    primeiroAno: primeiro?.anoEleicao ?? null,
    ultimoAno: ultimo?.anoEleicao ?? null,
    variacaoTotalAbsolutaCents:
      primeiro && ultimo && primeiro !== ultimo
        ? ultimo.totalDeclaradoCents - primeiro.totalDeclaradoCents
        : null,
    variacaoTotalPercentualNominal:
      primeiro && ultimo && primeiro !== ultimo
        ? percentual(ultimo.totalDeclaradoCents, primeiro.totalDeclaradoCents)
        : null,
    variacaoTotalPercentualReal: variacaoTotalReal,
    limitacoes,
    lacunas,
  };
}

/** Adaptador do AssetSummary existente para a entrada da série. */
export function patrimonioEntradaDeAssetSummary(
  summary: AssetSummary,
  sourceUrl: string | null = null,
): PatrimonioEntrada {
  return {
    electionYear: summary.electionYear,
    totalCents: summary.totalCents,
    itemCount: summary.itemCount,
    byType: summary.byType,
    sourceUrl,
    sourceGeneratedAt: summary.sourceGeneratedAt,
  };
}
