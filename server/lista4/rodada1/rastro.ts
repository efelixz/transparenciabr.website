/**
 * Item 1 — Rastro do real: seguir um valor da origem (emenda/dotação) ao
 * empenho/contrato, ao pagamento e à entrega, etapa por etapa.
 * Cada etapa só consta com documento de fonte oficial; etapa sem documento
 * é lacuna nomeada. Nunca afirmamos entrega sem documento de entrega.
 * Valores não são somados entre etapas (são momentos diferentes do mesmo
 * dinheiro); dentro da etapa, soma parcial não é apresentada como total.
 */
import {
  arred2, dataIsoValida, fonteOficialValida, valorDocumentadoValido,
  type FonteOficial, type Lacuna,
} from "./fonte";

export type TipoEtapa = "origem" | "empenho-contrato" | "pagamento" | "entrega";

export const ORDEM_ETAPAS: { tipo: TipoEtapa; rotulo: string; lacunaSemDocumento: string }[] = [
  { tipo: "origem", rotulo: "Origem (emenda/dotação)",
    lacunaSemDocumento: "Sem documento oficial da origem (emenda/dotação) nesta base: não sabemos de onde o valor saiu." },
  { tipo: "empenho-contrato", rotulo: "Empenho / contrato",
    lacunaSemDocumento: "Sem documento oficial de empenho ou contrato nesta base: o compromisso formal não está documentado aqui." },
  { tipo: "pagamento", rotulo: "Pagamento",
    lacunaSemDocumento: "Sem documento oficial de pagamento nesta base: não afirmamos que foi pago, nem que não foi." },
  { tipo: "entrega", rotulo: "Entrega",
    lacunaSemDocumento: "Sem documento oficial de entrega (termo de recebimento, medição, ateste) nesta base: não afirmamos que foi entregue." },
];

export type RegistroEtapa = {
  tipo: TipoEtapa;
  descricao: string;
  /** null = valor não consta no documento (lacuna, não é R$ 0). */
  valor: number | null;
  data: string | null; // ISO
  documentoId?: string | null;
  fonte: FonteOficial;
};

export type EtapaRastro = {
  tipo: TipoEtapa;
  rotulo: string;
  status: "documentada" | "sem-documento";
  registros: RegistroEtapa[];
  /** Soma dos valores da etapa; null se sem documento ou se algum valor é lacuna. */
  totalEtapa: number | null;
  lacuna: string | null;
};

export type RastroDoReal = {
  status: "ok" | "sem-dado";
  titulo: string;
  etapas: EtapaRastro[];
  /** Registros descartados por fonte não oficial/inválida (imprensa não entra). */
  registrosDescartados: number;
  lacunas: Lacuna[];
  nota: string;
};

const NOTA_RASTRO =
  "Cada etapa só aparece como documentada com registro de fonte oficial. Etapa sem documento é lacuna nomeada: " +
  "não prova que a etapa não aconteceu, só que ela não está documentada nesta base. Valores de etapas diferentes " +
  "não são somados entre si.";

export function montarRastro(
  titulo: string,
  registros: RegistroEtapa[],
): RastroDoReal {
  let descartados = 0;
  const validos = registros.filter((r) => {
    const ok = ORDEM_ETAPAS.some((e) => e.tipo === r.tipo) &&
      !!r.descricao?.trim() && fonteOficialValida(r.fonte) &&
      (r.valor === null || valorDocumentadoValido(r.valor)) &&
      (r.data === null || dataIsoValida(r.data));
    if (!ok) descartados++;
    return ok;
  });

  const lacunas: Lacuna[] = [];
  const etapas: EtapaRastro[] = ORDEM_ETAPAS.map(({ tipo, rotulo, lacunaSemDocumento }) => {
    const daEtapa = validos.filter((r) => r.tipo === tipo)
      .sort((a, b) => (a.data ?? "9999").localeCompare(b.data ?? "9999"));
    if (!daEtapa.length) {
      lacunas.push({ status: "sem-dado", motivo: `${rotulo}: ${lacunaSemDocumento}` });
      return { tipo, rotulo, status: "sem-documento" as const, registros: [], totalEtapa: null, lacuna: lacunaSemDocumento };
    }
    const semValor = daEtapa.some((r) => r.valor === null);
    const lacuna = semValor
      ? "Ao menos um documento da etapa sem valor informado: total da etapa não calculado (soma parcial não é total)."
      : null;
    if (lacuna) lacunas.push({ status: "nao-calculado", motivo: `${rotulo}: ${lacuna}` });
    return { tipo, rotulo, status: "documentada" as const, registros: daEtapa,
      totalEtapa: semValor ? null : arred2(daEtapa.reduce((s, r) => s + (r.valor ?? 0), 0)), lacuna };
  });

  if (descartados)
    lacunas.push({ status: "indisponivel",
      motivo: `${descartados} registro(s) descartado(s) por falta de fonte oficial válida; notícia/imprensa não documenta etapa neste rastro.` });

  return { status: validos.length ? "ok" : "sem-dado", titulo, etapas,
    registrosDescartados: descartados, lacunas, nota: NOTA_RASTRO };
}
