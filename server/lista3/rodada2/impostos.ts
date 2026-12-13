/**
 * Item 6 — Calculadora de carga de impostos (ESTIMATIVA rotulada).
 *
 * Não existe "imposto exato da pessoa" calculável aqui: tributo embutido no
 * consumo varia por produto/serviço/UF, e desconto em folha depende do
 * vínculo. Por isso TODA alíquota é parâmetro explícito: ou informada pelo
 * usuário (ex.: alíquota efetiva do holerite) ou acompanhada de fonte
 * identificada. O consumo entra como FAIXA (mín–máx) e o resultado é faixa,
 * nunca um valor único apresentado como exato. Nada é persistido; entradas
 * são só valores agregados mensais/anuais, sem dado pessoal.
 */
import { arred2, fonteValida, type FonteIdentificada } from "./fonte";

export type EntradaImpostos = {
  rendaBrutaMensal: number;
  /** Alíquota efetiva de descontos em folha (IR + contribuição), % — do holerite. */
  aliquotaFolhaPercentual: number;
  gastoConsumoMensal: number;
  /** Faixa estimada de tributos embutidos no consumo, % do gasto. */
  aliquotaConsumoMinPercentual: number;
  aliquotaConsumoMaxPercentual: number;
  /** IPTU + IPVA + outros anuais informados (R$/ano); 0/ausente = não incluído. */
  impostosPatrimonioAnual?: number;
  /** Fonte da faixa de consumo, se vier de estudo identificado (senão: parâmetro do usuário). */
  fonteAliquotaConsumo?: FonteIdentificada;
};

export type ParametroImposto = {
  nome: string;
  valor: string;
  origem: "parametro-do-usuario" | "fonte-identificada";
  fonte?: FonteIdentificada;
};

export type Faixa = { minimo: number; maximo: number };

export type ResultadoImpostos = {
  status: "estimativa";
  aviso: string;
  componentesMensais: {
    folha: number;
    consumo: Faixa;
    patrimonio: number;
    total: Faixa;
  };
  totalAnual: Faixa;
  percentualDaRenda: Faixa;
  /** Dias do ano equivalentes à carga estimada (faixa) — leitura ilustrativa. */
  diasEquivalentesAno: Faixa;
  parametros: ParametroImposto[];
  premissas: string[];
  limitacoes: string[];
};

export function validarEntradaImpostos(e: Partial<EntradaImpostos>): string[] {
  const p: string[] = [];
  const num = (v: unknown, nome: string, min: number, max: number) => {
    if (!Number.isFinite(v) || (v as number) < min || (v as number) > max)
      p.push(`${nome} fora de ${min}–${max}`);
  };
  num(e.rendaBrutaMensal, "rendaBrutaMensal", 0.01, 10_000_000);
  num(e.aliquotaFolhaPercentual, "aliquotaFolhaPercentual", 0, 100);
  num(e.gastoConsumoMensal, "gastoConsumoMensal", 0, 10_000_000);
  num(e.aliquotaConsumoMinPercentual, "aliquotaConsumoMinPercentual", 0, 100);
  num(e.aliquotaConsumoMaxPercentual, "aliquotaConsumoMaxPercentual", 0, 100);
  if (Number.isFinite(e.aliquotaConsumoMinPercentual) && Number.isFinite(e.aliquotaConsumoMaxPercentual) &&
      (e.aliquotaConsumoMinPercentual as number) > (e.aliquotaConsumoMaxPercentual as number))
    p.push("aliquotaConsumoMinPercentual maior que a máxima (faixa invertida)");
  if (e.impostosPatrimonioAnual !== undefined)
    num(e.impostosPatrimonioAnual, "impostosPatrimonioAnual", 0, 10_000_000);
  if (e.fonteAliquotaConsumo !== undefined && !fonteValida(e.fonteAliquotaConsumo))
    p.push("fonteAliquotaConsumo inválida (oficial ou pesquisa identificada com metodologia)");
  return p;
}

export function estimarCargaImpostos(e: EntradaImpostos): ResultadoImpostos {
  const problemas = validarEntradaImpostos(e);
  if (problemas.length) throw new Error(`Entrada inválida: ${problemas.join("; ")}`);

  const folha = e.rendaBrutaMensal * (e.aliquotaFolhaPercentual / 100);
  const consumo: Faixa = {
    minimo: e.gastoConsumoMensal * (e.aliquotaConsumoMinPercentual / 100),
    maximo: e.gastoConsumoMensal * (e.aliquotaConsumoMaxPercentual / 100),
  };
  const patrimonio = (e.impostosPatrimonioAnual ?? 0) / 12;
  const total: Faixa = { minimo: folha + consumo.minimo + patrimonio, maximo: folha + consumo.maximo + patrimonio };
  const pct = (v: number) => (v / e.rendaBrutaMensal) * 100;
  const faixa = (f: Faixa): Faixa => ({ minimo: arred2(f.minimo), maximo: arred2(f.maximo) });

  const parametros: ParametroImposto[] = [
    { nome: "Alíquota efetiva em folha (IR + contribuição)", valor: `${e.aliquotaFolhaPercentual}% da renda bruta`,
      origem: "parametro-do-usuario" },
    { nome: "Tributos embutidos no consumo (faixa)", valor: `${e.aliquotaConsumoMinPercentual}%–${e.aliquotaConsumoMaxPercentual}% do gasto de consumo`,
      origem: e.fonteAliquotaConsumo ? "fonte-identificada" : "parametro-do-usuario",
      ...(e.fonteAliquotaConsumo ? { fonte: e.fonteAliquotaConsumo } : {}) },
    { nome: "Impostos de patrimônio (IPTU/IPVA/outros)", valor: `R$ ${arred2(e.impostosPatrimonioAnual ?? 0)}/ano informados`,
      origem: "parametro-do-usuario" },
  ];

  return {
    status: "estimativa",
    aviso: "Estimativa em faixa, não é o imposto exato de ninguém: o valor real depende dos produtos comprados, da UF, do vínculo de trabalho e de deduções. Confira holerite e notas fiscais para o seu caso.",
    componentesMensais: { folha: arred2(folha), consumo: faixa(consumo), patrimonio: arred2(patrimonio), total: faixa(total) },
    totalAnual: faixa({ minimo: total.minimo * 12, maximo: total.maximo * 12 }),
    percentualDaRenda: faixa({ minimo: pct(total.minimo), maximo: pct(total.maximo) }),
    diasEquivalentesAno: faixa({ minimo: (pct(total.minimo) / 100) * 365, maximo: (pct(total.maximo) / 100) * 365 }),
    parametros,
    premissas: [
      "Renda, gasto de consumo e impostos anuais exatamente como informados; nada é buscado em cadastro nem fica salvo.",
      `Consumo tributado pela faixa informada (${e.aliquotaConsumoMinPercentual}%–${e.aliquotaConsumoMaxPercentual}%): a incerteza aparece como faixa no resultado, não escondida num número só.`,
      "Impostos anuais de patrimônio divididos por 12 só para comparar no mês; o vencimento real é o do carnê/guia.",
      ...(e.gastoConsumoMensal > e.rendaBrutaMensal
        ? ["Gasto de consumo informado acima da renda bruta: o percentual da renda pode passar de 100% — confira os valores."]
        : []),
    ],
    limitacoes: [
      "Não separa ICMS, PIS/Cofins, ISS etc.: sem a cesta real de compras e a UF, separar seria inventar precisão.",
      "Não inclui taxas, multas, contribuição sindical, previdência privada nem tributos pagos pelo empregador (FGTS, INSS patronal) — incluí-los mudaria o conceito da conta.",
      "Alíquota em folha é a efetiva informada; tabela progressiva, deduções e restituição de IR não são recalculadas aqui.",
    ],
  };
}
