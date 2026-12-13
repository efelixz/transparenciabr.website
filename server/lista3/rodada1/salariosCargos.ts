import { fonteOficialUrl, type Envelope } from "./tipos";

/**
 * Item 5 — Comparador de salários de cargos.
 * Mesma régua para comparar: só é "comparável" registro com a MESMA régua
 * (ex.: subsídio bruto mensal) e o MESMO período dos demais, cada cargo com
 * sua fonte oficial. Período/régua diferente = marcado não comparável, com o
 * motivo — nunca misturado na mesma régua. Lacuna é valor null visível
 * ("não informado"), nunca zero. Não há vencedor nem ranking: a ordem é a
 * institucional fixa abaixo, não a do valor.
 */

export type CargoComparado =
  | "presidente"
  | "ministro"
  | "deputado_federal"
  | "senador"
  | "prefeito"
  | "vereador";

export interface CargoModelo {
  cargo: CargoComparado;
  rotulo: string;
  esfera: "federal" | "municipal";
  fonteEsperada: string;
  exigeMunicipio: boolean;
}

/** Modelo de cargos (sem nenhum valor: valor só vem de loader com fonte). */
export const CARGOS_MODELO: CargoModelo[] = [
  { cargo: "presidente", rotulo: "Presidente da República", esfera: "federal", fonteEsperada: "Diário Oficial / Portal da Transparência (Presidência)", exigeMunicipio: false },
  { cargo: "ministro", rotulo: "Ministro de Estado", esfera: "federal", fonteEsperada: "Diário Oficial / Portal da Transparência (ministério)", exigeMunicipio: false },
  { cargo: "deputado_federal", rotulo: "Deputado federal", esfera: "federal", fonteEsperada: "Câmara dos Deputados (remuneração publicada)", exigeMunicipio: false },
  { cargo: "senador", rotulo: "Senador", esfera: "federal", fonteEsperada: "Senado Federal (remuneração publicada)", exigeMunicipio: false },
  { cargo: "prefeito", rotulo: "Prefeito", esfera: "municipal", fonteEsperada: "Portal da transparência do município / lei municipal do subsídio", exigeMunicipio: true },
  { cargo: "vereador", rotulo: "Vereador", esfera: "municipal", fonteEsperada: "Câmara municipal / lei municipal do subsídio", exigeMunicipio: true },
];

export type ReguaSalarial =
  | "subsidio_bruto_mensal"
  | "remuneracao_bruta_mensal"
  | "remuneracao_liquida_mensal";

export const ROTULOS_REGUA: Record<ReguaSalarial, string> = {
  subsidio_bruto_mensal: "Subsídio bruto mensal",
  remuneracao_bruta_mensal: "Remuneração bruta mensal",
  remuneracao_liquida_mensal: "Remuneração líquida mensal",
};

export interface RegistroSalarioCargo {
  cargo: CargoComparado;
  /** Município para prefeito/vereador; null nos cargos federais. */
  municipio?: string | null;
  valorMensalCents: number | null;
  periodo: string; // "AAAA-MM" da referência publicada
  regua: ReguaSalarial;
  fonteNome: string;
  fonteUrl: string; // precisa ser oficial
  [extra: string]: unknown; // ignorado na saída de propósito
}

export interface LinhaComparador {
  cargo: CargoComparado;
  rotulo: string;
  municipio: string | null;
  /** null = lacuna visível (não informado), nunca zero. */
  valorMensalCents: number | null;
  periodo: string | null;
  regua: ReguaSalarial | null;
  fonteNome: string | null;
  fonteUrl: string | null;
  comparavel: boolean;
  motivoNaoComparavel: string | null;
}

export interface SalariosCargosDados {
  periodoReferencia: string | null;
  reguaReferencia: ReguaSalarial | null;
  reguaRotulo: string | null;
  municipio: string | null;
  linhas: LinhaComparador[];
  /** Comparador sem vencedor: valores lado a lado, sem ranking. */
  semVencedor: true;
  descartadosSemFonteOficial: number;
}

const PERIODO_RE = /^\d{4}-(0[1-9]|1[0-2])$/;

export function compararSalariosCargos(
  registros: RegistroSalarioCargo[],
  opts: {
    periodoReferencia?: string | null;
    reguaReferencia?: ReguaSalarial | null;
    municipio?: string | null;
  } = {},
): Envelope<SalariosCargosDados> {
  const lacunas: string[] = [];
  const municipio = opts.municipio?.trim() || null;
  const periodoRef =
    opts.periodoReferencia && PERIODO_RE.test(opts.periodoReferencia)
      ? opts.periodoReferencia
      : null;
  if (opts.periodoReferencia && !periodoRef)
    lacunas.push("Período de referência inválido (use AAAA-MM); comparação sem período comum não é feita.");
  const reguaRef = opts.reguaReferencia ?? null;
  if (!periodoRef || !reguaRef)
    lacunas.push(
      "Sem período e régua de referência definidos, nenhum cargo é marcado comparável: informe periodo (AAAA-MM) e regua para comparar na mesma régua.",
    );
  if (!municipio)
    lacunas.push("Sem município informado, prefeito e vereador ficam em lacuna (subsídio municipal varia por cidade).");

  let descartados = 0;
  const validos: Array<RegistroSalarioCargo & { fonteUrlOficial: string }> = [];
  for (const r of registros ?? []) {
    const fonteUrlOficial = fonteOficialUrl(r?.fonteUrl);
    const modelo = CARGOS_MODELO.find((c) => c.cargo === r?.cargo);
    if (
      !modelo || !fonteUrlOficial || !r.fonteNome?.trim() || !PERIODO_RE.test(r.periodo ?? "") ||
      !(r.regua in ROTULOS_REGUA) ||
      (r.valorMensalCents !== null &&
        !(Number.isSafeInteger(r.valorMensalCents) && r.valorMensalCents >= 0))
    ) {
      descartados++;
      continue;
    }
    validos.push({ ...r, fonteUrlOficial });
  }
  if (descartados > 0)
    lacunas.push(`${descartados} registro(s) descartado(s) por falta de fonte oficial, período/régua válidos ou valor inválido.`);

  const linhas: LinhaComparador[] = CARGOS_MODELO.map((modelo) => {
    const base: LinhaComparador = {
      cargo: modelo.cargo,
      rotulo: modelo.rotulo,
      municipio: modelo.exigeMunicipio ? municipio : null,
      valorMensalCents: null,
      periodo: null,
      regua: null,
      fonteNome: null,
      fonteUrl: null,
      comparavel: false,
      motivoNaoComparavel: null,
    };
    if (modelo.exigeMunicipio && !municipio)
      return { ...base, motivoNaoComparavel: "Município não informado." };
    const doCargo = validos.filter(
      (r) =>
        r.cargo === modelo.cargo &&
        (!modelo.exigeMunicipio ||
          (r.municipio ?? "").trim().toLowerCase() === (municipio ?? "").toLowerCase()),
    );
    if (doCargo.length === 0) {
      lacunas.push(`${modelo.rotulo}: sem registro oficial entregue (fonte esperada: ${modelo.fonteEsperada}). Lacuna não é zero.`);
      return { ...base, motivoNaoComparavel: "Sem registro oficial entregue." };
    }
    // Prefere o registro na régua/período de referência; senão mostra o
    // registro existente marcado não comparável (não esconde nem mistura).
    const naReferencia = doCargo.filter(
      (r) => periodoRef && reguaRef && r.periodo === periodoRef && r.regua === reguaRef,
    );
    const candidatos = naReferencia.length ? naReferencia : doCargo;
    const valoresDistintos = new Set(candidatos.map((r) => r.valorMensalCents));
    if (candidatos.length > 1 && valoresDistintos.size > 1) {
      lacunas.push(`${modelo.rotulo}: registros oficiais conflitantes para a mesma referência; nenhum valor é escolhido sem conferência.`);
      return { ...base, motivoNaoComparavel: "Registros oficiais conflitantes; valor não escolhido." };
    }
    const escolhido = candidatos[0];
    const comparavel = naReferencia.length > 0 && escolhido.valorMensalCents !== null;
    const motivo = comparavel
      ? null
      : escolhido.valorMensalCents === null
        ? "Valor não publicado na fonte oficial (lacuna, não zero)."
        : !periodoRef || !reguaRef
          ? "Sem período/régua de referência para comparar."
          : escolhido.periodo !== periodoRef
            ? `Período ${escolhido.periodo} ≠ referência ${periodoRef}: não comparável.`
            : `Régua "${ROTULOS_REGUA[escolhido.regua]}" ≠ referência "${reguaRef ? ROTULOS_REGUA[reguaRef] : ""}": não comparável.`;
    return {
      ...base,
      valorMensalCents: escolhido.valorMensalCents,
      periodo: escolhido.periodo,
      regua: escolhido.regua,
      fonteNome: escolhido.fonteNome.trim(),
      fonteUrl: escolhido.fonteUrlOficial,
      comparavel,
      motivoNaoComparavel: motivo,
    };
  });

  const comparaveis = linhas.filter((l) => l.comparavel).length;
  return {
    status: comparaveis === 0 ? "lacuna" : lacunas.length ? "parcial" : "ok",
    fonte: "Fonte oficial de cada cargo (ver linha a linha)",
    fonteUrl: null,
    periodo: periodoRef,
    limitacoes: [
      "Comparação só na mesma régua e no mesmo período; benefício/verba indenizatória fora da régua escolhida não entra.",
      "Sem vencedor e sem ranking: ordem institucional fixa, valores lado a lado com fonte e período.",
    ],
    lacunas,
    dados: {
      periodoReferencia: periodoRef,
      reguaReferencia: reguaRef,
      reguaRotulo: reguaRef ? ROTULOS_REGUA[reguaRef] : null,
      municipio,
      linhas,
      semVencedor: true,
      descartadosSemFonteOficial: descartados,
    },
  };
}
