/**
 * Item 5 — Preço de referência de compra pública: mediana de itens
 * comparáveis de compras oficiais, com amostra, período e critério de
 * comparabilidade visíveis. Amostra abaixo do mínimo = mediana não
 * calculada (lacuna, nunca zero). Desvio em relação à mediana é só
 * aritmética descritiva, com limitações — nenhuma conclusão sobre o
 * preço ser justo ou indevido é emitida aqui.
 */
import {
  arred2, dataIsoValida, fonteOficialValida, normalizarNome, valorDocumentadoValido,
  type FonteOficial, type Lacuna,
} from "./fonte";

export type ItemCompraOficial = {
  descricaoItem: string;
  /** Código de catálogo oficial (ex.: CATMAT/CATSER), quando consta. */
  codigoCatalogo?: string | null;
  unidade: string;
  quantidade?: number | null;
  /** Preço unitário documentado; null = lacuna (fora da amostra). */
  precoUnitario: number | null;
  dataCompra: string; // ISO
  orgaoNome?: string | null;
  municipioNome?: string | null;
  uf?: string | null;
  fonte: FonteOficial;
};

export type ConsultaPrecoReferencia = {
  codigoCatalogo?: string;
  descricaoItem?: string;
  unidade: string;
  periodoInicio: string; // ISO
  periodoFim: string; // ISO
  /** Preço a situar em relação à mediana (opcional, só desvio descritivo). */
  precoComparado?: number;
  amostraMinima?: number;
};

export type PrecoReferencia = {
  status: "ok" | "amostra-insuficiente" | "sem-dado";
  criterioComparabilidade: string;
  periodo: { inicio: string; fim: string };
  amostra: number;
  amostraMinima: number;
  itensForaDaAmostra: { semPreco: number; incompativeis: number; descartadosInvalidos: number };
  mediana: number | null;
  minimo: number | null;
  maximo: number | null;
  desvio: { precoComparado: number; percentualEmRelacaoAMediana: number; leitura: string } | null;
  fontes: FonteOficial[];
  lacunas: Lacuna[];
  limitacoes: string[];
  nota: string;
};

const LIMITACOES = [
  "Itens com a mesma descrição/código podem diferir em qualidade, marca, garantia e condições de entrega.",
  "Quantidade comprada, região, prazo e urgência afetam o preço e não são ajustados nesta mediana.",
  "A amostra cobre só as compras oficiais coletadas nesta base no período; não é o mercado inteiro.",
];
const NOTA_PRECO =
  "Mediana descritiva de compras oficiais comparáveis. Estar acima ou abaixo dela, sozinho, não conclui nada " +
  "sobre o preço ser justo ou indevido — isso exige análise do processo de compra, que esta página não faz.";

export function precoDeReferencia(
  itens: ItemCompraOficial[],
  consulta: ConsultaPrecoReferencia,
): PrecoReferencia {
  const amostraMinima = consulta.amostraMinima ?? 5;
  if (!consulta.unidade?.trim()) throw new Error("unidade é obrigatória p/ comparabilidade");
  if (!consulta.codigoCatalogo?.trim() && !consulta.descricaoItem?.trim())
    throw new Error("informe codigoCatalogo ou descricaoItem");
  if (!dataIsoValida(consulta.periodoInicio) || !dataIsoValida(consulta.periodoFim) ||
      consulta.periodoInicio > consulta.periodoFim)
    throw new Error("período inválido (ISO, início ≤ fim)");
  if (!Number.isInteger(amostraMinima) || amostraMinima < 3 || amostraMinima > 100)
    throw new Error("amostraMinima fora de 3–100");
  if (consulta.precoComparado !== undefined && !valorDocumentadoValido(consulta.precoComparado))
    throw new Error("precoComparado inválido");

  const criterio = consulta.codigoCatalogo?.trim()
    ? `Mesmo código de catálogo (${consulta.codigoCatalogo.trim()}), mesma unidade (${consulta.unidade.trim()}), compra oficial entre ${consulta.periodoInicio} e ${consulta.periodoFim}.`
    : `Mesma descrição normalizada ("${consulta.descricaoItem!.trim()}"), mesma unidade (${consulta.unidade.trim()}), compra oficial entre ${consulta.periodoInicio} e ${consulta.periodoFim}. Sem código de catálogo, descrições iguais podem esconder itens diferentes.`;

  let semPreco = 0, incompativeis = 0, descartados = 0;
  const precos: number[] = [];
  const fontes = new Map<string, FonteOficial>();
  for (const item of itens) {
    const valido = !!item.descricaoItem?.trim() && !!item.unidade?.trim() &&
      dataIsoValida(item.dataCompra) && fonteOficialValida(item.fonte) &&
      (item.precoUnitario === null || valorDocumentadoValido(item.precoUnitario));
    if (!valido) { descartados++; continue; }
    const compativel =
      normalizarNome(item.unidade) === normalizarNome(consulta.unidade) &&
      item.dataCompra >= consulta.periodoInicio && item.dataCompra <= consulta.periodoFim &&
      (consulta.codigoCatalogo?.trim()
        ? (item.codigoCatalogo ?? "").trim() === consulta.codigoCatalogo.trim()
        : normalizarNome(item.descricaoItem) === normalizarNome(consulta.descricaoItem!));
    if (!compativel) { incompativeis++; continue; }
    if (item.precoUnitario === null) { semPreco++; continue; }
    precos.push(item.precoUnitario);
    fontes.set(item.fonte.url, item.fonte);
  }
  precos.sort((a, b) => a - b);

  const base = { criterioComparabilidade: criterio,
    periodo: { inicio: consulta.periodoInicio, fim: consulta.periodoFim },
    amostra: precos.length, amostraMinima,
    itensForaDaAmostra: { semPreco, incompativeis, descartadosInvalidos: descartados },
    fontes: [...fontes.values()], limitacoes: LIMITACOES, nota: NOTA_PRECO };

  if (!precos.length) {
    return { ...base, status: "sem-dado", mediana: null, minimo: null, maximo: null, desvio: null,
      lacunas: [{ status: "sem-dado",
        motivo: "Nenhuma compra oficial comparável com preço documentado no período nesta base. Sem amostra, não há preço de referência — ausência não é preço zero." }] };
  }
  if (precos.length < amostraMinima) {
    return { ...base, status: "amostra-insuficiente", mediana: null, minimo: null, maximo: null, desvio: null,
      lacunas: [{ status: "nao-calculado",
        motivo: `Amostra de ${precos.length} compra(s) comparável(is), abaixo do mínimo de ${amostraMinima}: mediana não calculada para não fingir precisão com poucos casos.` }] };
  }

  const meio = Math.floor(precos.length / 2);
  const mediana = arred2(precos.length % 2 ? precos[meio] : (precos[meio - 1] + precos[meio]) / 2);
  const lacunas: Lacuna[] = [];
  if (semPreco)
    lacunas.push({ status: "nao-calculado",
      motivo: `${semPreco} item(ns) comparável(is) sem preço documentado ficaram fora da amostra.` });

  let desvio: PrecoReferencia["desvio"] = null;
  if (consulta.precoComparado !== undefined) {
    if (mediana === 0) {
      lacunas.push({ status: "nao-calculado",
        motivo: "Mediana documentada é R$ 0: desvio percentual não calculado (divisão por zero)." });
    } else {
      const percentual = arred2(((consulta.precoComparado - mediana) / mediana) * 100);
      desvio = { precoComparado: consulta.precoComparado, percentualEmRelacaoAMediana: percentual,
        leitura: percentual === 0
          ? "Preço comparado igual à mediana da amostra."
          : `Preço comparado ${Math.abs(percentual)}% ${percentual > 0 ? "acima" : "abaixo"} da mediana da amostra de ${precos.length} compras oficiais comparáveis. É só posição em relação à amostra, com as limitações abaixo.` };
    }
  }

  return { ...base, status: "ok", mediana, minimo: precos[0], maximo: precos[precos.length - 1],
    desvio, lacunas };
}
