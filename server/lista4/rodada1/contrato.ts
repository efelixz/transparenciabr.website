/**
 * Item 2 — Contrato explicado em 1 página; Item 3 — Aditivos que estouram.
 * Só fato oficial (PNCP/órgão). Campo ausente aparece como lacuna nomeada,
 * nunca some nem vira zero. Alerta de aditivo é comparação aritmética com
 * limiar e fórmula visíveis — não declara irregularidade.
 */
import {
  arred2, dataIsoValida, fonteOficialValida, problemasDaFonte,
  problemasDoDocumentoEmpresa, valorDocumentadoValido,
  type FonteOficial, type Lacuna,
} from "./fonte";

export type AditivoOficial = {
  numero?: string | null;
  data?: string | null; // ISO
  /** Acréscimo documentado; null = lacuna (não é zero). */
  valorAcrescimo: number | null;
  valorSupressao?: number | null;
  novaVigenciaFim?: string | null;
  objeto?: string | null;
  /** Sem fonte própria, usa a fonte do contrato (rotulado na saída). */
  fonte?: FonteOficial | null;
};

export type ContratoOficial = {
  idPncp?: string | null;
  numeroContrato?: string | null;
  orgaoNome: string;
  municipioNome?: string | null;
  uf?: string | null;
  empresaNome: string;
  /** Chave interna (CNPJ); nunca incluído nas saídas. CPF rejeita o registro. */
  empresaDocumento?: string | null;
  objeto?: string | null;
  valorOriginal: number | null;
  valorAtual?: number | null;
  dataAssinatura?: string | null;
  vigenciaInicio?: string | null;
  vigenciaFim?: string | null;
  /** null = aditivos desconhecidos (lacuna); [] = nenhum aditivo documentado. */
  aditivos: AditivoOficial[] | null;
  fonte: FonteOficial;
};

export function problemasDoContrato(c: Partial<ContratoOficial>): string[] {
  const p: string[] = [];
  if (!c.orgaoNome?.trim()) p.push("órgão contratante ausente");
  if (!c.empresaNome?.trim()) p.push("empresa contratada ausente");
  p.push(...problemasDoDocumentoEmpresa(c.empresaDocumento));
  if (c.valorOriginal !== null && c.valorOriginal !== undefined && !valorDocumentadoValido(c.valorOriginal))
    p.push("valorOriginal inválido (use null p/ lacuna, nunca chute)");
  if (c.valorAtual !== null && c.valorAtual !== undefined && !valorDocumentadoValido(c.valorAtual))
    p.push("valorAtual inválido");
  for (const campo of ["dataAssinatura", "vigenciaInicio", "vigenciaFim"] as const)
    if (c[campo] != null && !dataIsoValida(c[campo])) p.push(`${campo} deve ser ISO yyyy-mm-dd ou null`);
  if (c.uf != null && !/^[A-Z]{2}$/.test(c.uf)) p.push("uf inválida");
  if (!fonteOficialValida(c.fonte)) p.push(...problemasDaFonte(c.fonte));
  if (c.aditivos != null && !Array.isArray(c.aditivos)) p.push("aditivos deve ser lista ou null (lacuna)");
  return p;
}

const reais = (v: number) =>
  v.toLocaleString("pt-BR", { style: "currency", currency: "BRL" });

export type CampoExplicado = {
  rotulo: string;
  /** Valor em linguagem simples; null = lacuna (campo continua visível). */
  valor: string | null;
  lacuna: string | null;
};

export type ContratoExplicado = {
  status: "ok" | "invalido" | "sem-dado";
  problemas: string[];
  campos: CampoExplicado[];
  resumoSimples: string | null;
  aditivos: {
    quantidade: number | null;
    totalAcrescimos: number | null;
    totalSupressoes: number | null;
    lacuna: string | null;
    itens: { numero: string | null; data: string | null; valorAcrescimo: number | null;
             valorSupressao: number | null; objeto: string | null; fonteDoAditivo: "propria" | "do-contrato" }[];
  };
  fonte: FonteOficial | null;
  /** Link p/ o registro oficial (PNCP), quando há contrato válido. */
  linkFonte: string | null;
  lacunas: Lacuna[];
  nota: string;
};

const NOTA_CONTRATO =
  "Explicação montada só com os campos do registro oficial indicado. Campo sem dado aparece como lacuna; " +
  "esta página não afirma que o objeto foi entregue — entrega só consta com documento próprio (ver Rastro do real).";

export function explicarContrato(c: ContratoOficial | null | undefined): ContratoExplicado {
  const vazio = { quantidade: null, totalAcrescimos: null, totalSupressoes: null, lacuna: null, itens: [] };
  if (!c) {
    return { status: "sem-dado", problemas: [], campos: [], resumoSimples: null,
      aditivos: { ...vazio, lacuna: "Sem contrato localizado na fonte oficial nesta base." },
      fonte: null, linkFonte: null, nota: NOTA_CONTRATO,
      lacunas: [{ status: "sem-dado", motivo: "Nenhum contrato oficial foi carregado para este identificador. Ausência de registro aqui não prova que o contrato não existe." }] };
  }
  const problemas = problemasDoContrato(c);
  if (problemas.length) {
    return { status: "invalido", problemas, campos: [], resumoSimples: null,
      aditivos: { ...vazio, lacuna: "Contrato descartado por problema de fonte/registro; nada é exibido como fato." },
      fonte: null, linkFonte: null, nota: NOTA_CONTRATO,
      lacunas: [{ status: "indisponivel", motivo: `Registro não exibido: ${problemas.join("; ")}.` }] };
  }

  const lacunas: Lacuna[] = [];
  const campo = (rotulo: string, valor: string | null, motivoLacuna: string): CampoExplicado => {
    if (valor === null) lacunas.push({ status: "sem-dado", motivo: motivoLacuna });
    return { rotulo, valor, lacuna: valor === null ? motivoLacuna : null };
  };
  const campos: CampoExplicado[] = [
    campo("O que foi contratado (objeto)", c.objeto?.trim() || null,
      "Objeto não consta no registro oficial coletado."),
    campo("Quem contratou (órgão)", c.orgaoNome, "Órgão não consta."),
    campo("Quem foi contratado (empresa)", c.empresaNome, "Empresa não consta."),
    campo("Valor original", c.valorOriginal === null ? null : reais(c.valorOriginal),
      "Valor original não consta no registro oficial coletado (lacuna, não é R$ 0)."),
    campo("Valor atual", c.valorAtual == null ? null : reais(c.valorAtual),
      "Valor atual não consta no registro oficial coletado (lacuna, não é R$ 0)."),
    campo("Assinatura", c.dataAssinatura ?? null, "Data de assinatura não consta no registro coletado."),
    campo("Vigência",
      c.vigenciaInicio || c.vigenciaFim
        ? `${c.vigenciaInicio ?? "início não informado"} até ${c.vigenciaFim ?? "fim não informado"}`
        : null,
      "Vigência não consta no registro oficial coletado."),
    campo("Número do contrato", c.numeroContrato?.trim() || null,
      "Número do contrato não consta no registro coletado."),
    campo("Identificador no PNCP", c.idPncp?.trim() || null,
      "Identificador PNCP não consta no registro coletado."),
  ];

  let aditivos: ContratoExplicado["aditivos"];
  if (c.aditivos === null) {
    const motivo = "Aditivos desconhecidos nesta coleta (lacuna): não afirmamos que não houve aditivo.";
    lacunas.push({ status: "sem-dado", motivo });
    aditivos = { ...vazio, lacuna: motivo };
  } else {
    const itens = c.aditivos.map((a) => ({
      numero: a.numero ?? null, data: a.data ?? null,
      valorAcrescimo: a.valorAcrescimo, valorSupressao: a.valorSupressao ?? null,
      objeto: a.objeto ?? null,
      fonteDoAditivo: (fonteOficialValida(a.fonte) ? "propria" : "do-contrato") as "propria" | "do-contrato",
    }));
    const semValor = itens.some((a) => a.valorAcrescimo === null);
    const lacuna = semValor
      ? "Ao menos um aditivo sem valor de acréscimo documentado: total de acréscimos não calculado (soma parcial não é total)."
      : null;
    if (lacuna) lacunas.push({ status: "nao-calculado", motivo: lacuna });
    aditivos = {
      quantidade: itens.length,
      totalAcrescimos: semValor ? null : arred2(itens.reduce((s, a) => s + (a.valorAcrescimo ?? 0), 0)),
      totalSupressoes: itens.some((a) => a.valorSupressao === null) && itens.length ? null
        : arred2(itens.reduce((s, a) => s + (a.valorSupressao ?? 0), 0)),
      lacuna, itens,
    };
  }

  const partes = [
    `${c.orgaoNome} contratou ${c.empresaNome}`,
    c.objeto?.trim() ? `para: ${c.objeto.trim()}` : "objeto não informado no registro oficial",
    c.valorOriginal === null ? "valor original não informado no registro oficial"
      : `por ${reais(c.valorOriginal)} (valor original)`,
    aditivos.quantidade === null ? "aditivos desconhecidos nesta coleta"
      : aditivos.quantidade === 0 ? "sem aditivo documentado nesta coleta"
      : `com ${aditivos.quantidade} aditivo(s) documentado(s)`,
  ];
  return { status: "ok", problemas: [], campos,
    resumoSimples: partes.join("; ") + ".",
    aditivos, fonte: c.fonte, linkFonte: c.fonte.url, lacunas, nota: NOTA_CONTRATO };
}

// ── Item 3: aditivos que estouram o limiar ──────────────────────────────────

export type AlertaAditivo = {
  idPncp: string | null;
  numeroContrato: string | null;
  orgaoNome: string;
  empresaNome: string;
  objeto: string | null;
  valorOriginal: number;
  totalAcrescimos: number;
  totalSupressoes: number;
  /** (acréscimos − supressões) / valorOriginal × 100. */
  percentualLiquido: number;
  quantidadeAditivos: number;
  fonte: FonteOficial;
};

export type ResultadoAlertasAditivos = {
  status: "ok" | "sem-dado";
  limiarPercentual: number;
  formula: string;
  alertas: AlertaAditivo[];
  contratosAvaliados: number;
  naoCalculados: { identificacao: string; lacuna: string }[];
  descartadosInvalidos: number;
  lacunas: Lacuna[];
  nota: string;
};

const NOTA_ALERTA =
  "Alerta é só comparação aritmética entre aditivos documentados e o valor original, acima do limiar escolhido. " +
  "Não declara irregularidade: aditivo pode ter previsão legal e justificativa no processo, que esta página não avalia.";

export function alertasDeAditivos(
  contratos: ContratoOficial[],
  opcoes: { limiarPercentual?: number } = {},
): ResultadoAlertasAditivos {
  const limiar = opcoes.limiarPercentual ?? 25;
  if (!Number.isFinite(limiar) || limiar <= 0 || limiar > 1000)
    throw new Error("limiarPercentual fora de 0–1000");
  const formula =
    `percentual líquido = (soma dos acréscimos documentados − soma das supressões documentadas) ÷ valor original × 100; ` +
    `alerta quando percentual líquido > ${limiar}% (limiar configurável, não é juízo jurídico).`;

  const alertas: AlertaAditivo[] = [];
  const naoCalculados: ResultadoAlertasAditivos["naoCalculados"] = [];
  let avaliados = 0, descartados = 0;

  for (const c of contratos) {
    if (problemasDoContrato(c).length) { descartados++; continue; }
    const id = c.idPncp ?? c.numeroContrato ?? `${c.orgaoNome} × ${c.empresaNome}`;
    if (c.valorOriginal === null || c.valorOriginal === 0) {
      naoCalculados.push({ identificacao: id, lacuna: c.valorOriginal === null
        ? "Valor original não consta (lacuna): percentual não calculado, não é 0%."
        : "Valor original documentado é R$ 0: percentual não calculado (divisão por zero não vira alerta)." });
      continue;
    }
    if (c.aditivos === null) {
      naoCalculados.push({ identificacao: id, lacuna: "Aditivos desconhecidos nesta coleta (lacuna): não afirmamos que não houve aditivo." });
      continue;
    }
    // Só fato oficial: aditivo com fonte própria inválida não entra na soma;
    // sem fonte própria, vale a fonte oficial do contrato.
    const semFato = c.aditivos.some((a) =>
      a.valorAcrescimo === null || !valorDocumentadoValido(a.valorAcrescimo) ||
      (a.valorSupressao != null && !valorDocumentadoValido(a.valorSupressao)) ||
      (a.fonte != null && !fonteOficialValida(a.fonte)));
    if (semFato) {
      naoCalculados.push({ identificacao: id,
        lacuna: "Ao menos um aditivo sem valor documentado ou sem fonte oficial válida: total não calculado (soma parcial não é total)." });
      continue;
    }
    avaliados++;
    const acrescimos = arred2(c.aditivos.reduce((s, a) => s + (a.valorAcrescimo ?? 0), 0));
    const supressoes = arred2(c.aditivos.reduce((s, a) => s + (a.valorSupressao ?? 0), 0));
    const percentual = arred2(((acrescimos - supressoes) / c.valorOriginal) * 100);
    if (percentual > limiar) {
      alertas.push({ idPncp: c.idPncp ?? null, numeroContrato: c.numeroContrato ?? null,
        orgaoNome: c.orgaoNome, empresaNome: c.empresaNome, objeto: c.objeto ?? null,
        valorOriginal: c.valorOriginal, totalAcrescimos: acrescimos, totalSupressoes: supressoes,
        percentualLiquido: percentual, quantidadeAditivos: c.aditivos.length, fonte: c.fonte });
    }
  }
  alertas.sort((a, b) => b.percentualLiquido - a.percentualLiquido);

  const lacunas: Lacuna[] = [];
  if (!contratos.length)
    lacunas.push({ status: "sem-dado", motivo: "Nenhum contrato oficial carregado nesta base ainda; sem contratos, não há alerta nem percentual — ausência não é 0%." });
  if (descartados)
    lacunas.push({ status: "indisponivel", motivo: `${descartados} registro(s) descartado(s) por fonte/registro inválido; não entraram no cálculo.` });

  return { status: contratos.length ? "ok" : "sem-dado", limiarPercentual: limiar, formula,
    alertas, contratosAvaliados: avaliados, naoCalculados, descartadosInvalidos: descartados,
    lacunas, nota: NOTA_ALERTA };
}
