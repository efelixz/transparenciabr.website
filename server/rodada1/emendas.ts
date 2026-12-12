import AdmZip from "adm-zip";
import { parse } from "csv-parse/sync";
import { officialRequest } from "../postgres/officialRequest";

/**
 * Rodada 1 · item 3 — Emendas parlamentares com destino.
 *
 * Fonte oficial primária: Portal da Transparência (CGU).
 * - Download de dados anual (sem chave):
 *   https://portaldatransparencia.gov.br/download-de-dados/emendas-parlamentares/{ano}
 *   ZIP com CSV `;` em latin-1; colunas oficiais: "Ano da Emenda",
 *   "Código da Emenda", "Tipo de Emenda", "Autor da Emenda",
 *   "Número da emenda", "Localidade de aplicação do recurso",
 *   "Código Função", "Nome Função", "Código Subfunção",
 *   "Nome Subfunção", "Valor Empenhado", "Valor Liquidado",
 *   "Valor Pago", "Valor Restos A Pagar Inscritos",
 *   "Valor Restos A Pagar Cancelados", "Valor Restos A Pagar Pagos".
 * - API de dados (exige chave `chave-api-dados`, segredo do servidor):
 *   GET https://api.portaldatransparencia.gov.br/api-de-dados/emendas
 *   O parser JSON aceita os campos dessa API; a chave NUNCA vai para o
 *   cliente nem para este módulo (quem chama injeta o fetch).
 *
 * Honestidade:
 * - Empenhado, liquidado e pago são etapas da execução: NÃO se somam.
 * - Localidade "MÚLTIPLO"/nacional não é repartida entre municípios.
 * - Município/UF só são extraídos quando a localidade oficial traz o
 *   padrão "MUNICÍPIO - UF" (ou só a UF); o texto original é preservado.
 * - Órgão executor não consta do arquivo principal de emendas (fica no
 *   arquivo de favorecidos/documentos): sai null + lacuna, nunca chute.
 * - Autor é o nome como a fonte escreve. Vínculo com político da base só
 *   existe quando o coordenador injeta mapa verificado (routes.ts);
 *   semelhança de nome não vira vínculo.
 */

export interface EmendaRegistro {
  codigo: string | null;
  ano: number;
  numero: string | null;
  tipo: string | null;
  autorNome: string | null;
  localidadeOriginal: string | null;
  destinoTipo: "municipio" | "uf" | "multiplo" | "nacional" | "nao_informado";
  municipio: string | null;
  uf: string | null;
  funcao: string | null;
  subfuncao: string | null;
  orgaoExecutor: string | null;
  empenhadoCents: number | null;
  liquidadoCents: number | null;
  pagoCents: number | null;
  restosInscritosCents: number | null;
  restosCanceladosCents: number | null;
  restosPagosCents: number | null;
  fonteUrl: string;
}

export interface EmendasResumo {
  totalRegistros: number;
  /** Etapas separadas; somá-las entre si é erro (são fases do mesmo dinheiro). */
  execucao: {
    empenhadoCents: number;
    liquidadoCents: number;
    pagoCents: number;
    restosInscritosCents: number;
    restosPagosCents: number;
    /** pago/empenhado; null sem empenho positivo. Não é "eficiência". */
    percentualPagoSobreEmpenhado: number | null;
    registrosSemValor: number;
  };
  porDestino: Array<{ destino: string; uf: string | null; registros: number; pagoCents: number; empenhadoCents: number }>;
  porFuncao: Array<{ funcao: string; registros: number; pagoCents: number; empenhadoCents: number }>;
  porAutor: Array<{ autorNome: string; registros: number; pagoCents: number; empenhadoCents: number }>;
  lacunas: string[];
}

export const PORTAL_EMENDAS_DOWNLOAD = (ano: number) =>
  `https://portaldatransparencia.gov.br/download-de-dados/emendas-parlamentares/${ano}`;

const UFS = new Set(
  "AC AL AP AM BA CE DF ES GO MA MT MS MG PA PB PR PE PI RJ RN RS RO RR SC SP SE TO".split(" "),
);

const texto = (v: unknown): string | null =>
  typeof v === "string" && v.trim() && v.trim() !== "-1" ? v.trim() : null;

/** Valor do Portal: número (API) ou "1.234.567,89" (CSV). Inválido = null, não zero. */
export function portalMoneyToCents(value: unknown): number | null {
  if (typeof value === "number") {
    if (!Number.isFinite(value)) return null;
    const cents = Math.round(value * 100);
    return Number.isSafeInteger(cents) ? cents : null;
  }
  const raw = texto(value);
  if (!raw) return null;
  const match = raw.match(/^(-?)(?:(\d{1,3}(?:\.\d{3})+)|\d+),(\d{2})$/);
  if (!match) return null;
  const inteiro = raw.replace(/^-/, "").split(",")[0].replace(/\./g, "");
  const cents = Number(BigInt(inteiro) * 100n + BigInt(match[3])) * (match[1] === "-" ? -1 : 1);
  return Number.isSafeInteger(cents) ? cents : null;
}

export function classificarDestino(localidade: string | null): Pick<EmendaRegistro, "destinoTipo" | "municipio" | "uf"> {
  if (!localidade) return { destinoTipo: "nao_informado", municipio: null, uf: null };
  const normalizada = localidade.toUpperCase();
  if (/M[ÚU]LTIPL/.test(normalizada)) return { destinoTipo: "multiplo", municipio: null, uf: null };
  if (/NACIONAL|TODO O BRASIL|UNI[ÃA]O/.test(normalizada)) {
    return { destinoTipo: "nacional", municipio: null, uf: null };
  }
  const municipioUf = localidade.match(/^(.+?)\s*[-–/]\s*([A-Z]{2})$/);
  if (municipioUf && UFS.has(municipioUf[2])) {
    return { destinoTipo: "municipio", municipio: municipioUf[1].trim(), uf: municipioUf[2] };
  }
  if (UFS.has(normalizada)) return { destinoTipo: "uf", municipio: null, uf: normalizada };
  return { destinoTipo: "nao_informado", municipio: null, uf: null };
}

function montarEmenda(campos: {
  codigo?: unknown; ano?: unknown; numero?: unknown; tipo?: unknown; autor?: unknown;
  localidade?: unknown; funcao?: unknown; subfuncao?: unknown; orgao?: unknown;
  empenhado?: unknown; liquidado?: unknown; pago?: unknown;
  restosInscritos?: unknown; restosCancelados?: unknown; restosPagos?: unknown;
}, fonteUrl: string): EmendaRegistro | null {
  const ano = Number(campos.ano);
  if (!Number.isInteger(ano) || ano < 2000 || ano > 2100) return null;
  const localidade = texto(campos.localidade);
  return {
    codigo: texto(campos.codigo),
    ano,
    numero: texto(campos.numero),
    tipo: texto(campos.tipo),
    autorNome: texto(campos.autor),
    localidadeOriginal: localidade,
    ...classificarDestino(localidade),
    funcao: texto(campos.funcao),
    subfuncao: texto(campos.subfuncao),
    orgaoExecutor: texto(campos.orgao),
    empenhadoCents: portalMoneyToCents(campos.empenhado),
    liquidadoCents: portalMoneyToCents(campos.liquidado),
    pagoCents: portalMoneyToCents(campos.pago),
    restosInscritosCents: portalMoneyToCents(campos.restosInscritos),
    restosCanceladosCents: portalMoneyToCents(campos.restosCancelados),
    restosPagosCents: portalMoneyToCents(campos.restosPagos),
    fonteUrl,
  };
}

/** Linhas do CSV oficial do download de dados (cabeçalhos em português). */
export function parsePortalEmendasCsvRows(
  rows: Array<Record<string, string>>,
  fonteUrl: string,
): EmendaRegistro[] {
  return rows.flatMap((row) => {
    const emenda = montarEmenda(
      {
        codigo: row["Código da Emenda"],
        ano: row["Ano da Emenda"],
        numero: row["Número da emenda"] ?? row["Número da Emenda"],
        tipo: row["Tipo de Emenda"],
        autor: row["Autor da Emenda"],
        localidade: row["Localidade de aplicação do recurso"] ?? row["Localidade do gasto"],
        funcao: row["Nome Função"] ?? row["Função"],
        subfuncao: row["Nome Subfunção"] ?? row["Subfunção"],
        orgao: row["Órgão"] ?? row["Nome Órgão"],
        empenhado: row["Valor Empenhado"],
        liquidado: row["Valor Liquidado"],
        pago: row["Valor Pago"],
        restosInscritos: row["Valor Restos A Pagar Inscritos"],
        restosCancelados: row["Valor Restos A Pagar Cancelados"],
        restosPagos: row["Valor Restos A Pagar Pagos"],
      },
      fonteUrl,
    );
    return emenda ? [emenda] : [];
  });
}

/** Payload da API de dados do Portal (array de objetos camelCase). */
export function parsePortalEmendasApiJson(payload: unknown, fonteUrl: string): EmendaRegistro[] {
  if (!Array.isArray(payload)) throw new Error("Payload de emendas do Portal não é uma lista");
  return payload.flatMap((item) => {
    if (!item || typeof item !== "object") return [];
    const row = item as Record<string, unknown>;
    const emenda = montarEmenda(
      {
        codigo: row.codigoEmenda,
        ano: row.ano ?? row.anoEmenda,
        numero: row.numeroEmenda,
        tipo: row.tipoEmenda,
        autor: row.autor,
        localidade: row.localidadeDoGasto ?? row.localidade,
        funcao: row.funcao,
        subfuncao: row.subfuncao,
        orgao: row.orgao ?? row.nomeOrgao,
        empenhado: row.valorEmpenhado,
        liquidado: row.valorLiquidado,
        pago: row.valorPago,
        restosInscritos: row.valorRestoInscrito ?? row.valorRestosInscritos,
        restosCancelados: row.valorRestoCancelado ?? row.valorRestosCancelados,
        restosPagos: row.valorRestoPago ?? row.valorRestosPagos,
      },
      fonteUrl,
    );
    return emenda ? [emenda] : [];
  });
}

const soma = (valores: Array<number | null>) =>
  valores.reduce<number>((total, valor) => {
    const resultado = total + (valor ?? 0);
    if (!Number.isSafeInteger(resultado)) throw new Error("Total de emendas acima do limite seguro");
    return resultado;
  }, 0);

export function resumirEmendas(emendas: EmendaRegistro[]): EmendasResumo {
  const agrupar = (chave: (e: EmendaRegistro) => string | null) => {
    const mapa = new Map<string, { registros: number; pagoCents: number; empenhadoCents: number }>();
    for (const emenda of emendas) {
      const nome = chave(emenda);
      if (!nome) continue;
      const bucket = mapa.get(nome) ?? { registros: 0, pagoCents: 0, empenhadoCents: 0 };
      bucket.registros++;
      bucket.pagoCents = soma([bucket.pagoCents, emenda.pagoCents]);
      bucket.empenhadoCents = soma([bucket.empenhadoCents, emenda.empenhadoCents]);
      mapa.set(nome, bucket);
    }
    return [...mapa.entries()]
      .map(([nome, bucket]) => ({ nome, ...bucket }))
      .sort((a, b) => b.pagoCents - a.pagoCents || b.empenhadoCents - a.empenhadoCents || a.nome.localeCompare(b.nome));
  };

  const empenhado = soma(emendas.map((e) => e.empenhadoCents));
  const pago = soma(emendas.map((e) => e.pagoCents));
  const lacunas: string[] = [
    "Empenhado, liquidado e pago são etapas da execução do mesmo recurso e não devem ser somados entre si.",
  ];
  if (emendas.some((e) => e.destinoTipo === "multiplo" || e.destinoTipo === "nacional")) {
    lacunas.push("Emendas com localidade múltipla ou nacional não são repartidas entre municípios ou UFs.");
  }
  if (emendas.some((e) => !e.orgaoExecutor)) {
    lacunas.push("Órgão executor não consta do arquivo principal de emendas do Portal; exige o arquivo de favorecidos/documentos.");
  }
  if (emendas.some((e) => e.empenhadoCents === null && e.pagoCents === null)) {
    lacunas.push("Há registros sem valor de execução legível na fonte; eles contam como registro, não como zero.");
  }
  if (!emendas.length) lacunas.push("Nenhuma emenda retornada pela fonte oficial para o filtro consultado.");

  return {
    totalRegistros: emendas.length,
    execucao: {
      empenhadoCents: empenhado,
      liquidadoCents: soma(emendas.map((e) => e.liquidadoCents)),
      pagoCents: pago,
      restosInscritosCents: soma(emendas.map((e) => e.restosInscritosCents)),
      restosPagosCents: soma(emendas.map((e) => e.restosPagosCents)),
      percentualPagoSobreEmpenhado: empenhado > 0 ? Math.round((pago / empenhado) * 1000) / 10 : null,
      registrosSemValor: emendas.filter((e) => e.empenhadoCents === null && e.pagoCents === null).length,
    },
    porDestino: agrupar((e) => e.localidadeOriginal).map(({ nome, ...bucket }) => ({
      destino: nome,
      uf: emendas.find((e) => e.localidadeOriginal === nome)?.uf ?? null,
      ...bucket,
    })),
    porFuncao: agrupar((e) => e.funcao).map(({ nome, ...bucket }) => ({ funcao: nome, ...bucket })),
    porAutor: agrupar((e) => e.autorNome).map(({ nome, ...bucket }) => ({ autorNome: nome, ...bucket })),
    lacunas,
  };
}

export type FetchOficialEmendas = (url: string) => Promise<Response>;

/**
 * Baixa o ZIP anual oficial e parseia o CSV. Pesado por natureza: a rota
 * usa cache em memória por ano e o coordenador deve migrar para
 * importador/snapshot no banco (documentado no doc da rodada).
 */
export async function fetchPortalEmendasAno(
  ano: number,
  fetchFn: FetchOficialEmendas = (url) => officialRequest(url),
): Promise<{ emendas: EmendaRegistro[]; fonteUrl: string }> {
  if (!Number.isInteger(ano) || ano < 2014 || ano > new Date().getFullYear()) {
    throw new Error("Ano de emendas fora do intervalo do download oficial");
  }
  const fonteUrl = PORTAL_EMENDAS_DOWNLOAD(ano);
  const resposta = await fetchFn(fonteUrl);
  if (!resposta.ok) throw new Error(`Portal da Transparência: HTTP ${resposta.status}`);
  const buffer = Buffer.from(await resposta.arrayBuffer());
  if (buffer.length > 200 * 1024 * 1024) throw new Error("Arquivo de emendas acima do limite de segurança");
  const zip = new AdmZip(buffer);
  const entrada = zip.getEntries().find((item) => item.entryName.toLowerCase().endsWith(".csv"));
  if (!entrada || entrada.header.size > 500 * 1024 * 1024) {
    throw new Error("CSV de emendas ausente ou acima do limite no ZIP oficial");
  }
  const rows = parse(entrada.getData().toString("latin1"), {
    columns: (header: string[]) => {
      for (const coluna of ["Ano da Emenda", "Autor da Emenda", "Valor Pago"]) {
        if (!header.includes(coluna)) throw new Error(`Coluna oficial ausente no CSV de emendas: ${coluna}`);
      }
      return header;
    },
    bom: true,
    delimiter: ";",
    skip_empty_lines: true,
    max_record_size: 1024 * 1024,
  }) as Array<Record<string, string>>;
  return { emendas: parsePortalEmendasCsvRows(rows, fonteUrl), fonteUrl };
}
