/**
 * Item 9 — Presença real por sessão.
 *
 * Só lista OFICIAL explícita da casa (situação por sessão com fonte oficial).
 * Presença NUNCA é inferida de voto: ter votado não prova presença na sessão
 * inteira, e não ter votado não prova ausência — votos que venham na entrada
 * são ignorados de propósito.
 *
 * Percentual só com DENOMINADOR OFICIAL (total de sessões do período, com
 * fonte, e declaração de que a lista cobre o período inteiro). Sem
 * denominador oficial — ou com lista incompleta/inconsistente — o
 * percentual é null declarado, nunca estimado a partir das sessões que
 * por acaso foram carregadas.
 */
import { arred2, dataIsoValida, fonteOficialValida, lacuna, problemasDaFonte,
         textoLimpo, type FonteOficial, type Lacuna } from "./fonte";

export type SituacaoSessao =
  | "presente" | "ausente" | "ausencia-justificada" | "licenca" | "missao-oficial";

export type SessaoEntrada = {
  data: string; // ISO yyyy-mm-dd
  sessaoId?: string;
  situacao: SituacaoSessao;
  fonte?: FonteOficial;
};

export type EntradaPresenca = {
  politicoId: string;
  casa?: string;
  periodoRotulo?: string;
  sessoes?: SessaoEntrada[];
  denominadorOficial?: {
    totalSessoes: number;
    /** A fonte declara que a lista cobre TODAS as sessões do período. */
    listaCompleta: boolean;
    fonte?: FonteOficial;
  } | null;
  /** Ignorado de propósito: voto não infere presença. */
  votos?: unknown;
};

export type ResultadoPresenca = {
  status: "ok" | "sem-dado";
  politicoId: string;
  casa: string | null;
  periodoRotulo: string | null;
  sessoes: { data: string; sessaoId: string | null; situacao: SituacaoSessao; fonte: FonteOficial }[];
  contagens: Record<SituacaoSessao, number>;
  denominadorOficial: { totalSessoes: number; listaCompleta: boolean; fonte: FonteOficial } | null;
  /** null declarado quando não há denominador oficial utilizável. */
  percentualPresenca: number | null;
  percentualMotivo: string;
  formula: string;
  descartadas: { quantidade: number; motivos: string[] };
  lacuna: Lacuna | null;
  aviso: string;
};

const SITUACOES: SituacaoSessao[] = ["presente", "ausente", "ausencia-justificada", "licenca", "missao-oficial"];

export function avaliarPresenca(entrada: EntradaPresenca): ResultadoPresenca {
  const motivos = new Set<string>();
  let descartadas = 0;
  const validas: ResultadoPresenca["sessoes"] = [];
  const porChave = new Map<string, ResultadoPresenca["sessoes"][number]>();
  const conflitantes = new Set<string>();

  for (const s of entrada.sessoes ?? []) {
    const problemas: string[] = [];
    if (!dataIsoValida(s.data)) problemas.push("sessão sem data ISO válida");
    if (!SITUACOES.includes(s.situacao)) problemas.push(`situação desconhecida: ${String(s.situacao)}`);
    if (!fonteOficialValida(s.fonte))
      problemas.push(`sessão sem lista oficial da casa (${problemasDaFonte(s.fonte).join("; ")})`);
    if (problemas.length) { descartadas += 1; problemas.forEach((p) => motivos.add(p)); continue; }
    const sessao = { data: s.data, sessaoId: textoLimpo(s.sessaoId),
                     situacao: s.situacao, fonte: s.fonte as FonteOficial };
    const chave = `${sessao.data}|${sessao.sessaoId ?? ""}`;
    const anterior = porChave.get(chave);
    if (anterior && anterior.situacao !== sessao.situacao) conflitantes.add(chave);
    else if (!anterior) porChave.set(chave, sessao);
  }
  for (const [chave, sessao] of porChave) {
    if (conflitantes.has(chave)) {
      descartadas += 1;
      motivos.add("mesma sessão com situações conflitantes na lista oficial — excluída até a fonte se resolver, não escolhemos uma");
    } else validas.push(sessao);
  }
  validas.sort((a, b) => a.data.localeCompare(b.data));

  const contagens = Object.fromEntries(SITUACOES.map((s) => [s, 0])) as Record<SituacaoSessao, number>;
  for (const s of validas) contagens[s.situacao] += 1;

  const den = entrada.denominadorOficial;
  const denominadorOficial = den && Number.isInteger(den.totalSessoes) && den.totalSessoes > 0 &&
    fonteOficialValida(den.fonte)
    ? { totalSessoes: den.totalSessoes, listaCompleta: den.listaCompleta === true, fonte: den.fonte }
    : null;

  let percentualPresenca: number | null = null;
  let percentualMotivo: string;
  if (validas.length === 0) {
    percentualMotivo = "Sem lista oficial de presença carregada: percentual não calculado (null), nunca inferido de votos.";
  } else if (!denominadorOficial) {
    percentualMotivo = "Sem denominador oficial (total de sessões do período com fonte da casa): percentual = null declarado. Contagens das sessões carregadas são mostradas sem virar taxa.";
  } else if (!denominadorOficial.listaCompleta) {
    percentualMotivo = "A lista carregada não é declarada completa para o período: percentual = null, pois o numerador pode estar incompleto.";
  } else if (validas.length !== denominadorOficial.totalSessoes) {
    percentualMotivo = `Inconsistência: denominador oficial diz ${denominadorOficial.totalSessoes} sessões, mas há ${validas.length} sessões válidas na lista — percentual = null até a fonte fechar.`;
  } else {
    percentualPresenca = arred2((contagens.presente / denominadorOficial.totalSessoes) * 100);
    percentualMotivo = "Percentual calculado sobre o denominador oficial do período, com lista completa conferida sessão a sessão.";
  }

  return {
    status: validas.length ? "ok" : "sem-dado",
    politicoId: entrada.politicoId,
    casa: textoLimpo(entrada.casa), periodoRotulo: textoLimpo(entrada.periodoRotulo),
    sessoes: validas, contagens, denominadorOficial,
    percentualPresenca, percentualMotivo,
    formula: "percentual de presença = sessões 'presente' na lista oficial ÷ total oficial de sessões do período × 100. Ausência justificada, licença e missão oficial contam separados — não são presença nem falta simples.",
    descartadas: { quantidade: descartadas, motivos: [...motivos] },
    lacuna: validas.length ? null : lacuna(
      "Nenhuma sessão com lista oficial da casa carregada para este perfil/período — lacuna, não ausência. Presença nunca é inferida de voto."),
    aviso: "Presença vem só da lista oficial da casa, sessão a sessão. Votar (ou não votar) não é usado para inferir presença ou ausência.",
  };
}
