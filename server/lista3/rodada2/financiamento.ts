/**
 * Item 7 — Simulador de financiamento da casa (Price × SAC × aluguel).
 *
 * Matemática pura sobre parâmetros informados pelo usuário (valor, entrada,
 * taxa anual, prazo). NÃO é proposta de banco, não promete aprovação, taxa
 * nem valor de parcela de nenhuma instituição: taxa real depende de análise
 * de crédito, seguros obrigatórios, TR/indexador e contrato. Sem valorização
 * presumida do imóvel (isso seria especulação rotulada de conta).
 */
import { arred2 } from "./fonte";

export type EntradaFinanciamento = {
  valorImovel: number;
  entradaValor: number;
  /** Taxa de juros anual efetiva, % — parâmetro do usuário (ex.: de uma simulação bancária). */
  taxaJurosAnualPercentual: number;
  prazoMeses: number;
  /** Seguro/taxas mensais somados à parcela, se informados (R$/mês). */
  custosMensaisExtras?: number;
  /** ITBI, cartório etc. informados (R$, uma vez) — somados ao custo de aquisição. */
  custosAquisicao?: number;
  /** Aluguel mensal atual p/ comparação (R$/mês); ausente = sem comparação. */
  aluguelMensal?: number;
  /** Reajuste anual do aluguel, % — parâmetro explícito (padrão 0, declarado). */
  reajusteAluguelAnualPercentual?: number;
};

export type ResumoSistema = {
  sistema: "price" | "sac";
  primeiraParcela: number;
  ultimaParcela: number;
  /** Só Price tem parcela (quase) constante; no SAC é null. */
  parcelaConstante: number | null;
  totalParcelas: number;
  jurosTotais: number;
  /** Entrada + custos de aquisição + parcelas (com extras mensais). */
  custoTotalAquisicao: number;
};

export type ResultadoFinanciamento = {
  status: "simulacao";
  aviso: string;
  valorFinanciado: number;
  taxaMensalPercentual: number;
  price: ResumoSistema;
  sac: ResumoSistema;
  comparacaoAluguel: {
    aluguelMensalInicial: number;
    reajusteAnualPercentual: number;
    totalAluguelNoPrazo: number;
    /** Custo total de aquisição (Price) menos total de aluguel no mesmo prazo. */
    diferencaPriceMenosAluguel: number;
    diferencaSacMenosAluguel: number;
    nota: string;
  } | null;
  premissas: string[];
  limitacoes: string[];
};

export function validarEntradaFinanciamento(e: Partial<EntradaFinanciamento>): string[] {
  const p: string[] = [];
  const num = (v: unknown, nome: string, min: number, max: number) => {
    if (!Number.isFinite(v) || (v as number) < min || (v as number) > max)
      p.push(`${nome} fora de ${min}–${max}`);
  };
  num(e.valorImovel, "valorImovel", 1, 100_000_000);
  num(e.entradaValor, "entradaValor", 0, 100_000_000);
  if (Number.isFinite(e.valorImovel) && Number.isFinite(e.entradaValor) &&
      (e.entradaValor as number) >= (e.valorImovel as number))
    p.push("entradaValor deve ser menor que valorImovel (senão não há financiamento)");
  num(e.taxaJurosAnualPercentual, "taxaJurosAnualPercentual", 0, 100);
  if (!Number.isInteger(e.prazoMeses) || (e.prazoMeses as number) < 1 || (e.prazoMeses as number) > 420)
    p.push("prazoMeses deve ser inteiro entre 1 e 420");
  if (e.custosMensaisExtras !== undefined) num(e.custosMensaisExtras, "custosMensaisExtras", 0, 1_000_000);
  if (e.custosAquisicao !== undefined) num(e.custosAquisicao, "custosAquisicao", 0, 10_000_000);
  if (e.aluguelMensal !== undefined) num(e.aluguelMensal, "aluguelMensal", 0.01, 1_000_000);
  if (e.reajusteAluguelAnualPercentual !== undefined)
    num(e.reajusteAluguelAnualPercentual, "reajusteAluguelAnualPercentual", -50, 100);
  return p;
}

/** Taxa mensal equivalente à anual efetiva: (1+anual)^(1/12) − 1. */
export const taxaMensal = (taxaAnualPercentual: number) =>
  Math.pow(1 + taxaAnualPercentual / 100, 1 / 12) - 1;

function resumir(sistema: "price" | "sac", principal: number, i: number, n: number,
                 extras: number, entrada: number, custosAquisicao: number): ResumoSistema {
  let saldo = principal, totalParcelas = 0, juros = 0, primeira = 0, ultima = 0;
  const pmt = i === 0 ? principal / n : (principal * i) / (1 - Math.pow(1 + i, -n));
  const amortSac = principal / n;
  for (let mes = 1; mes <= n; mes++) {
    const juroMes = saldo * i;
    const amort = sistema === "price" ? pmt - juroMes : amortSac;
    const parcela = amort + juroMes + extras;
    if (mes === 1) primeira = parcela;
    ultima = parcela;
    totalParcelas += parcela;
    juros += juroMes;
    saldo -= amort;
  }
  return {
    sistema,
    primeiraParcela: arred2(primeira),
    ultimaParcela: arred2(ultima),
    parcelaConstante: sistema === "price" ? arred2(pmt + extras) : null,
    totalParcelas: arred2(totalParcelas),
    jurosTotais: arred2(juros),
    custoTotalAquisicao: arred2(entrada + custosAquisicao + totalParcelas),
  };
}

export function simularFinanciamento(e: EntradaFinanciamento): ResultadoFinanciamento {
  const problemas = validarEntradaFinanciamento(e);
  if (problemas.length) throw new Error(`Entrada inválida: ${problemas.join("; ")}`);
  const principal = e.valorImovel - e.entradaValor;
  const i = taxaMensal(e.taxaJurosAnualPercentual);
  const extras = e.custosMensaisExtras ?? 0;
  const custosAquisicao = e.custosAquisicao ?? 0;
  const price = resumir("price", principal, i, e.prazoMeses, extras, e.entradaValor, custosAquisicao);
  const sac = resumir("sac", principal, i, e.prazoMeses, extras, e.entradaValor, custosAquisicao);

  let comparacaoAluguel: ResultadoFinanciamento["comparacaoAluguel"] = null;
  if (e.aluguelMensal !== undefined) {
    const reajuste = e.reajusteAluguelAnualPercentual ?? 0;
    let totalAluguel = 0;
    for (let mes = 0; mes < e.prazoMeses; mes++)
      totalAluguel += e.aluguelMensal * Math.pow(1 + reajuste / 100, Math.floor(mes / 12));
    comparacaoAluguel = {
      aluguelMensalInicial: arred2(e.aluguelMensal),
      reajusteAnualPercentual: reajuste,
      totalAluguelNoPrazo: arred2(totalAluguel),
      diferencaPriceMenosAluguel: arred2(price.custoTotalAquisicao - totalAluguel),
      diferencaSacMenosAluguel: arred2(sac.custoTotalAquisicao - totalAluguel),
      nota: "Comparação só de desembolso no mesmo prazo: alugar não forma patrimônio nem imobiliza a entrada; financiar inclui entrada e custos de aquisição e termina com o imóvel. Valorização/desvalorização do imóvel NÃO é presumida.",
    };
  }

  return {
    status: "simulacao",
    aviso: "Simulação matemática com a taxa que você informou — não é proposta de banco, não promete aprovação nem a parcela de nenhuma instituição. Taxa real, seguros e indexador saem da análise de crédito e do contrato.",
    valorFinanciado: arred2(principal),
    taxaMensalPercentual: Math.round(i * 100 * 10000) / 10000,
    price, sac, comparacaoAluguel,
    premissas: [
      `Taxa anual efetiva de ${e.taxaJurosAnualPercentual}% convertida p/ mensal equivalente (${(i * 100).toFixed(4)}%/mês); sem TR/indexador, sem amortização extra, parcelas em dia.`,
      `Prazo de ${e.prazoMeses} meses; entrada de R$ ${arred2(e.entradaValor)}; custos mensais extras de R$ ${arred2(extras)}/mês e de aquisição de R$ ${arred2(custosAquisicao)} conforme informados (0 = não incluídos, não significa que não existam).`,
      "Price: parcela constante (amortização crescente). SAC: amortização constante (parcela decrescente, menos juros no total na mesma taxa/prazo).",
    ],
    limitacoes: [
      "Seguros obrigatórios (MIP/DFI), taxa de administração, avaliação do imóvel e ITBI/cartório só entram se informados nos custos.",
      "Não considera FGTS, subsídio, renda familiar, comprometimento de renda nem regras de programa habitacional — elegibilidade é do banco/programa.",
      "Arredondamento de centavos por parcela no contrato pode gerar diferença pequena vs. estes totais.",
    ],
  };
}
