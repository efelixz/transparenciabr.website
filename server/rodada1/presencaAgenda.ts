import { z } from "zod";
import { officialRequest } from "../postgres/officialRequest";

/**
 * Rodada 1 · item 2 — Presença e agenda parlamentares.
 *
 * Fontes oficiais:
 * - Câmara: API de Dados Abertos v2 (`GET /deputados/{id}/eventos`,
 *   `GET /eventos/{id}/deputados`) e arquivos anuais
 *   `eventosPresencaDeputados-{ano}.csv` + `eventos-{ano}.csv` +
 *   `eventosOrgaos-{ano}.csv` (mesmos arquivos já usados por
 *   server/postgres/importCamaraActivity.ts).
 * - Senado: SOMENTE lista oficial explícita de presença/ausência.
 *   Presença NUNCA é inferida de votação, discurso ou pauta: um senador
 *   pode votar e a lista de presença da sessão é outro documento.
 *   Enquanto o endpoint oficial dessa lista não for confirmado pelo
 *   coordenador, o parser aceita o payload quando ele existir e a rota
 *   devolve lacuna explícita para o Senado (ver routes.ts).
 *
 * Regra de honestidade: sem denominador oficial de sessões elegíveis
 * (mandato vigente, licenças, suplência), não calculamos percentual de
 * frequência nem contamos "faltas". Contamos apenas presenças
 * registradas e eventos de agenda, separados.
 */

export type Casa = "camara" | "senado";
export type PresencaEstado =
  | "registrada" // lista oficial de presença do evento encerrado
  | "ausencia_registrada" // só quando a lista oficial declara ausência
  | "agenda" // evento futuro/agendado: é compromisso, não presença
  | "nao_informada"; // fonte não declarou; nunca preencher por inferência

export interface PresencaRegistro {
  casa: Casa;
  parlamentarIdExterno: string;
  eventoId: string;
  tipoEvento: string | null;
  descricao: string | null;
  orgaoSigla: string | null;
  local: string | null;
  inicio: string | null; // ISO como veio da fonte
  fim: string | null;
  situacao: string | null;
  presenca: PresencaEstado;
  /** false quando falta contexto (órgão/situação) para classificar o evento. */
  contextoCompleto: boolean;
  fonteUrl: string;
}

export interface PresencaResumo {
  registros: PresencaRegistro[];
  presencasRegistradas: number;
  ausenciasRegistradas: number;
  eventosAgenda: number;
  eventosSemInformacaoPresenca: number;
  /** Só com denominador oficial de sessões elegíveis; senão null. */
  percentualPresenca: number | null;
  denominadorSessoesElegiveis: number | null;
  lacunas: string[];
}

const CAMARA_API = "https://dadosabertos.camara.leg.br/api/v2";
export const CAMARA_ARQUIVOS = "https://dadosabertos.camara.leg.br/arquivos";

const texto = (v: unknown): string | null =>
  typeof v === "string" && v.trim() ? v.trim() : typeof v === "number" ? String(v) : null;

const camaraEventoSchema = z.object({
  id: z.union([z.number(), z.string()]),
  dataHoraInicio: z.string().optional().nullable(),
  dataHoraFim: z.string().optional().nullable(),
  situacao: z.string().optional().nullable(),
  descricaoTipo: z.string().optional().nullable(),
  descricao: z.string().optional().nullable(),
  localCamara: z.object({ nome: z.string().optional().nullable() }).optional().nullable(),
  orgaos: z
    .array(z.object({ sigla: z.string().optional().nullable(), nome: z.string().optional().nullable() }))
    .optional()
    .nullable(),
});

function classificarCamara(situacao: string | null, fim: string | null, agora: Date): PresencaEstado {
  const sit = (situacao ?? "").toLowerCase();
  if (sit.includes("cancel")) return "nao_informada";
  const fimMs = fim ? Date.parse(fim) : NaN;
  // /deputados/{id}/eventos lista eventos de que o deputado participou;
  // evento encerrado no passado = presença registrada. Evento futuro ou
  // apenas convocado/agendado = agenda, jamais presença antecipada.
  if (sit.includes("encerrad") && Number.isFinite(fimMs) && fimMs <= agora.getTime()) return "registrada";
  if (Number.isFinite(fimMs) && fimMs > agora.getTime()) return "agenda";
  if (sit.includes("convocad") || sit.includes("agendad") || sit.includes("previst")) return "agenda";
  return "nao_informada";
}

/** Parser do payload oficial `GET /deputados/{id}/eventos` ({dados, links}). */
export function parseCamaraEventosDeputado(
  payload: unknown,
  deputadoIdExterno: string,
  agora: Date = new Date(),
): PresencaRegistro[] {
  const dados = (payload as { dados?: unknown })?.dados;
  if (!Array.isArray(dados)) throw new Error("Payload da Câmara sem lista 'dados' de eventos");
  const registros: PresencaRegistro[] = [];
  for (const item of dados) {
    const parsed = camaraEventoSchema.safeParse(item);
    if (!parsed.success) continue; // item malformado é descartado, nunca completado
    const ev = parsed.data;
    const eventoId = String(ev.id);
    registros.push({
      casa: "camara",
      parlamentarIdExterno: deputadoIdExterno,
      eventoId,
      tipoEvento: texto(ev.descricaoTipo),
      descricao: texto(ev.descricao),
      orgaoSigla: texto(ev.orgaos?.[0]?.sigla),
      local: texto(ev.localCamara?.nome),
      inicio: texto(ev.dataHoraInicio),
      fim: texto(ev.dataHoraFim),
      situacao: texto(ev.situacao),
      presenca: classificarCamara(texto(ev.situacao), texto(ev.dataHoraFim), agora),
      contextoCompleto: Boolean(ev.situacao && ev.orgaos?.length),
      fonteUrl: `${CAMARA_API}/eventos/${eventoId}/deputados`,
    });
  }
  return registros.sort((a, b) => (b.inicio ?? "").localeCompare(a.inicio ?? ""));
}

/**
 * Parser das linhas do arquivo anual oficial de presença cruzadas com
 * eventos/órgãos (mesmo cruzamento de importCamaraActivity.ts, aqui como
 * função pura reutilizável). Sem metadados do evento, a linha continua
 * sendo presença registrada no arquivo, mas com contextoCompleto=false e
 * lacuna declarada — não afirmamos que foi plenário nem sessão encerrada.
 */
export function parseCamaraPresencaCsv(
  presencaRows: Array<Record<string, string>>,
  eventosRows: Array<Record<string, string>> = [],
  orgaosRows: Array<Record<string, string>> = [],
  deputadoIdExterno?: string,
  agora: Date = new Date(),
): PresencaRegistro[] {
  const orgaoPorEvento = new Map<string, string>();
  for (const row of orgaosRows) {
    if (row.idEvento && row.siglaOrgao && !orgaoPorEvento.has(row.idEvento)) {
      orgaoPorEvento.set(row.idEvento, row.siglaOrgao);
    }
  }
  const eventoPorId = new Map(eventosRows.map((row) => [row.id, row]));
  const vistos = new Set<string>();
  const registros: PresencaRegistro[] = [];
  for (const row of presencaRows) {
    const eventoId = texto(row.idEvento);
    const deputadoId = texto(row.idDeputado);
    if (!eventoId || !deputadoId) continue;
    if (deputadoIdExterno && deputadoId !== deputadoIdExterno) continue;
    const chave = `${deputadoId}:${eventoId}`;
    if (vistos.has(chave)) continue;
    vistos.add(chave);
    const evento = eventoPorId.get(eventoId);
    const orgaoSigla = orgaoPorEvento.get(eventoId) ?? null;
    const situacao = evento ? texto(evento.situacao) : null;
    const fim = evento ? texto(evento.dataHoraFim) : null;
    // Com metadados: só conta como presença se o evento já encerrou.
    // Sem metadados: o arquivo é a lista de presença, mas sem contexto.
    const presenca: PresencaEstado = evento
      ? classificarCamara(situacao, fim, agora)
      : "registrada";
    registros.push({
      casa: "camara",
      parlamentarIdExterno: deputadoId,
      eventoId,
      tipoEvento: evento ? texto(evento.descricaoTipo) : null,
      descricao: evento ? texto(evento.descricao) : null,
      orgaoSigla,
      local: evento ? texto(evento.localCamaraNome ?? evento.local) : null,
      inicio: evento ? texto(evento.dataHoraInicio) : null,
      fim,
      situacao,
      presenca,
      contextoCompleto: Boolean(evento && orgaoSigla && situacao),
      fonteUrl: `${CAMARA_API}/eventos/${eventoId}/deputados`,
    });
  }
  return registros.sort((a, b) => (b.inicio ?? "").localeCompare(a.inicio ?? ""));
}

/**
 * Parser tolerante da agenda/lista do Senado (JSON espelho do XML oficial:
 * item único pode vir como objeto, vários como array). Só marca presença
 * ou ausência quando o payload traz lista explícita
 * (ListaPresenca/Presenca/Ausencia com o código do senador). Campos de
 * votação são ignorados de propósito.
 */
export function parseSenadoAgendaPresenca(
  payload: unknown,
  senadorCodigoExterno: string,
  fonteUrl: string,
): PresencaRegistro[] {
  if (!/^https:\/\/legis\.senado\.leg\.br\//.test(fonteUrl)) {
    throw new Error("Fonte do Senado deve ser URL oficial legis.senado.leg.br");
  }
  const eventos: Array<Record<string, unknown>> = [];
  const visitar = (node: unknown, profundidade: number) => {
    if (profundidade > 8 || node === null || typeof node !== "object") return;
    if (Array.isArray(node)) {
      node.forEach((item) => visitar(item, profundidade + 1));
      return;
    }
    const obj = node as Record<string, unknown>;
    const temCodigo = texto(obj.CodigoSessao ?? obj.CodigoReuniao ?? obj.CodigoEvento ?? obj.Codigo);
    const temData = texto(obj.DataSessao ?? obj.DataReuniao ?? obj.Data ?? obj.DataInicio);
    if (temCodigo && temData) eventos.push(obj);
    Object.values(obj).forEach((valor) => visitar(valor, profundidade + 1));
  };
  visitar(payload, 0);

  const codigosNaLista = (lista: unknown): Set<string> => {
    const codigos = new Set<string>();
    const coletar = (node: unknown) => {
      if (Array.isArray(node)) return node.forEach(coletar);
      if (node && typeof node === "object") {
        const obj = node as Record<string, unknown>;
        const codigo = texto(obj.CodigoParlamentar ?? obj.CodigoSenador ?? obj.Codigo);
        if (codigo) codigos.add(codigo);
        Object.values(obj).forEach(coletar);
      } else if (typeof node === "string" && /^\d+$/.test(node.trim())) {
        codigos.add(node.trim());
      }
    };
    coletar(lista);
    return codigos;
  };

  return eventos.map((ev) => {
    const presentes = codigosNaLista(ev.ListaPresenca ?? ev.Presenca ?? ev.Presentes);
    const ausentes = codigosNaLista(ev.ListaAusencia ?? ev.Ausencia ?? ev.Ausentes);
    const presenca: PresencaEstado = presentes.has(senadorCodigoExterno)
      ? "registrada"
      : ausentes.has(senadorCodigoExterno)
        ? "ausencia_registrada"
        : "nao_informada";
    return {
      casa: "senado" as const,
      parlamentarIdExterno: senadorCodigoExterno,
      eventoId: texto(ev.CodigoSessao ?? ev.CodigoReuniao ?? ev.CodigoEvento ?? ev.Codigo) ?? "",
      tipoEvento: texto(ev.TipoSessao ?? ev.TipoReuniao ?? ev.DescricaoTipo),
      descricao: texto(ev.Descricao ?? ev.Ementa ?? ev.Nome),
      orgaoSigla: texto(ev.SiglaOrgao ?? ev.Orgao),
      local: texto(ev.Local),
      inicio: texto(ev.DataSessao ?? ev.DataReuniao ?? ev.Data ?? ev.DataInicio),
      fim: texto(ev.DataFim ?? ev.HoraFim),
      situacao: texto(ev.Situacao ?? ev.Status),
      presenca,
      contextoCompleto: presenca !== "nao_informada",
      fonteUrl,
    };
  });
}

export function resumirPresenca(
  registros: PresencaRegistro[],
  opcoes: { denominadorSessoesElegiveis?: number | null; fonteDenominador?: string | null } = {},
): PresencaResumo {
  const presencas = registros.filter((r) => r.presenca === "registrada").length;
  const ausencias = registros.filter((r) => r.presenca === "ausencia_registrada").length;
  const agenda = registros.filter((r) => r.presenca === "agenda").length;
  const semInfo = registros.filter((r) => r.presenca === "nao_informada").length;
  const denominador = opcoes.denominadorSessoesElegiveis ?? null;
  const lacunas: string[] = [];
  if (!registros.length) lacunas.push("Nenhum evento retornado pela fonte oficial no período consultado.");
  if (semInfo) {
    lacunas.push(
      `${semInfo} evento(s) sem informação oficial de presença; presença não é inferida de votação ou pauta.`,
    );
  }
  if (registros.some((r) => !r.contextoCompleto)) {
    lacunas.push("Parte dos registros veio sem órgão/situação do evento; não afirmamos que foram sessões de plenário.");
  }
  let percentual: number | null = null;
  if (denominador !== null && denominador > 0 && opcoes.fonteDenominador) {
    percentual = Math.round((presencas / denominador) * 1000) / 10;
  } else {
    lacunas.push(
      "Sem denominador oficial de sessões elegíveis (mandato, licenças e suplência), não calculamos percentual de frequência nem número de faltas.",
    );
  }
  return {
    registros,
    presencasRegistradas: presencas,
    ausenciasRegistradas: ausencias,
    eventosAgenda: agenda,
    eventosSemInformacaoPresenca: semInfo,
    percentualPresenca: percentual,
    denominadorSessoesElegiveis: percentual === null ? null : denominador,
    lacunas,
  };
}

export type FetchOficial = (url: string) => Promise<Response>;

/** Busca paginada (teto de páginas) dos eventos oficiais de um deputado. */
export async function fetchCamaraEventosDeputado(
  deputadoIdExterno: string,
  periodo: { dataInicio?: string; dataFim?: string } = {},
  fetchFn: FetchOficial = (url) => officialRequest(url),
  maxPaginas = 10,
): Promise<{ registros: PresencaRegistro[]; fonteUrl: string; paginasLidas: number; truncado: boolean }> {
  if (!/^\d+$/.test(deputadoIdExterno)) throw new Error("Id externo do deputado deve ser numérico");
  const params = new URLSearchParams({ itens: "100", ordem: "DESC", ordenarPor: "dataHoraInicio" });
  if (periodo.dataInicio) params.set("dataInicio", periodo.dataInicio);
  if (periodo.dataFim) params.set("dataFim", periodo.dataFim);
  let url: string | null = `${CAMARA_API}/deputados/${deputadoIdExterno}/eventos?${params}`;
  const fonteUrl = url;
  const registros: PresencaRegistro[] = [];
  let paginas = 0;
  while (url && paginas < maxPaginas) {
    const resposta = await fetchFn(url);
    if (!resposta.ok) throw new Error(`Câmara Dados Abertos: HTTP ${resposta.status}`);
    const payload = (await resposta.json()) as { links?: Array<{ rel?: string; href?: string }> };
    registros.push(...parseCamaraEventosDeputado(payload, deputadoIdExterno));
    paginas++;
    const proxima = payload.links?.find((link) => link.rel === "next")?.href ?? null;
    // Só segue paginação dentro do domínio oficial.
    url = proxima && proxima.startsWith(`${CAMARA_API}/`) ? proxima : null;
  }
  return { registros, fonteUrl, paginasLidas: paginas, truncado: Boolean(url) };
}
