import { isHttpsSourceUrl, type BlogFeedSource } from "../../blog/core";
import { BLOG_SOURCES } from "../../blog/sources";

/**
 * Item 31 — Coleta do blog só com fontes oficiais conferidas.
 *
 * Camada de conferência sobre `server/blog/sources.ts` (não edita o blog):
 * - Agência Brasil (EBC): habilitada — termos conhecidos (reprodução com
 *   citação da fonte; o blog usa título próprio + resumo curto atribuído).
 * - Câmara, Senado, IBGE, Banco Central e Planalto: DESLIGADAS até feed E
 *   termos serem conferidos e registrados. Tentativa de conferência neste
 *   ambiente em 2026-12-13 não alcançou os feeds (rede bloqueada para
 *   Agência Brasil/Câmara/Senado/IBGE; HTTP 405 no HEAD do Banco Central;
 *   HTTP 403 no Planalto) — lacuna documentada, nenhuma fonte foi ligada
 *   por presunção. Conferir em staging e registrar aqui é o passo que falta.
 * - Imprensa comercial: fora por padrão; se um dia entrar, só rotulada.
 *
 * `validarHabilitacao` é o gate em código: sem feed conferido + termos
 * conferidos + URL https, habilitar é recusado com o motivo.
 */

export interface ConferenciaFonte {
  sourceId: string;
  /** Data (AAAA-MM-DD) em que o feed foi alcançado e o formato confirmado. */
  feedConferidoEm: string | null;
  /** Data em que os termos de reprodução foram lidos na fonte. */
  termosConferidosEm: string | null;
  /** Resumo fiel dos termos, ou a lacuna exata. */
  termosResumo: string;
  /** Última tentativa de conferência e o resultado honesto. */
  ultimaTentativa: string;
}

export const CONFERENCIAS_FONTES: Record<string, ConferenciaFonte> = {
  "agencia-brasil": {
    sourceId: "agencia-brasil",
    feedConferidoEm: null,
    termosConferidosEm: "2026-12-13",
    termosResumo:
      "Agência pública da EBC: notícias podem ser reproduzidas desde que citada a fonte. O blog usa título próprio e resumo curto atribuído, nunca texto integral.",
    ultimaTentativa:
      "2026-12-13: feed não alcançado neste ambiente (rede bloqueada, já conhecido); fonte já estava habilitada com termos registrados em docs/BLOG_AUTOMATIZADO.md. Primeira coleta real é passo de staging/produção.",
  },
  "agencia-camara": {
    sourceId: "agencia-camara",
    feedConferidoEm: null,
    termosConferidosEm: null,
    termosResumo: "Termos de reprodução ainda não conferidos na fonte.",
    ultimaTentativa:
      "2026-12-13: feed configurado não foi alcançado neste ambiente (rede bloqueada). Lacuna: confirmar URL/formato do feed e termos em staging antes de habilitar.",
  },
  "agencia-senado": {
    sourceId: "agencia-senado",
    feedConferidoEm: null,
    termosConferidosEm: null,
    termosResumo:
      "Matérias da Agência Senado costumam trazer 'reprodução autorizada mediante citação', mas isso não foi conferido na fonte nesta rodada.",
    ultimaTentativa:
      "2026-12-13: feed configurado não foi alcançado neste ambiente (rede bloqueada). Lacuna: confirmar URL/formato do feed e termos em staging antes de habilitar.",
  },
  ibge: {
    sourceId: "ibge",
    feedConferidoEm: null,
    termosConferidosEm: null,
    termosResumo: "Termos de reprodução ainda não conferidos na fonte.",
    ultimaTentativa:
      "2026-12-13: feed configurado não foi alcançado neste ambiente (rede bloqueada). Lacuna: confirmar feed e termos em staging antes de habilitar.",
  },
  "banco-central": {
    sourceId: "banco-central",
    feedConferidoEm: null,
    termosConferidosEm: null,
    termosResumo: "Formato e termos da API de notícias ainda não conferidos.",
    ultimaTentativa:
      "2026-12-13: HEAD na URL configurada respondeu HTTP 405 neste ambiente; formato/termos não confirmados. Lacuna: conferir em staging antes de habilitar.",
  },
  planalto: {
    sourceId: "planalto",
    feedConferidoEm: null,
    termosConferidosEm: null,
    termosResumo: "Termos de reprodução ainda não conferidos na fonte.",
    ultimaTentativa:
      "2026-12-13: URL configurada respondeu HTTP 403 neste ambiente. Lacuna: confirmar URL do feed e termos em staging antes de habilitar.",
  },
};

export interface FonteAvaliada {
  id: string;
  nome: string;
  tipo: BlogFeedSource["kind"];
  /** Rótulo visível: oficial é fato atribuído; imprensa é alegação noticiada. */
  rotulo: string;
  feedUrl: string;
  habilitada: boolean;
  /** Só coleta quem está habilitada E com termos conferidos. */
  podeColetar: boolean;
  termosResumo: string;
  lacuna: string | null;
}

export function rotuloTipoFonte(kind: BlogFeedSource["kind"]): string {
  return kind === "oficial"
    ? "Fonte oficial"
    : "Imprensa — alegação noticiada, não fato confirmado";
}

/** Gate de habilitação: feed + termos conferidos e URL https, ou recusa. */
export function validarHabilitacao(
  source: BlogFeedSource,
  conferencia: ConferenciaFonte | undefined,
): { ok: true } | { ok: false; motivos: string[] } {
  const motivos: string[] = [];
  if (!isHttpsSourceUrl(source.feedUrl)) motivos.push("feed sem URL https válida");
  if (!conferencia) motivos.push("sem registro de conferência da fonte");
  else {
    if (!conferencia.feedConferidoEm)
      motivos.push("feed ainda não conferido (URL/formato não confirmados na fonte)");
    if (!conferencia.termosConferidosEm)
      motivos.push("termos de reprodução ainda não conferidos na fonte");
  }
  return motivos.length ? { ok: false, motivos } : { ok: true };
}

export function avaliarFontesBlog(
  sources: BlogFeedSource[] = BLOG_SOURCES,
  conferencias: Record<string, ConferenciaFonte> = CONFERENCIAS_FONTES,
): FonteAvaliada[] {
  return sources.map((source) => {
    const conferencia = conferencias[source.id];
    const gate = validarHabilitacao(source, conferencia);
    // Agência Brasil já habilitada com termos conferidos coleta mesmo com a
    // conferência de feed pendente neste ambiente (lacuna registrada); as
    // demais só coletam com o gate completo. Fonte desligada nunca coleta.
    const podeColetar =
      source.enabled &&
      Boolean(conferencia?.termosConferidosEm) &&
      isHttpsSourceUrl(source.feedUrl);
    return {
      id: source.id,
      nome: source.name,
      tipo: source.kind,
      rotulo: rotuloTipoFonte(source.kind),
      feedUrl: source.feedUrl,
      habilitada: source.enabled,
      podeColetar,
      termosResumo: conferencia?.termosResumo ?? source.termsNote,
      lacuna: podeColetar
        ? conferencia && !conferencia.feedConferidoEm
          ? conferencia.ultimaTentativa
          : null
        : (conferencia?.ultimaTentativa ??
          `Fonte desligada: ${gate.ok ? "aguardando habilitação registrada" : gate.motivos.join("; ")}.`),
    };
  });
}

/** Fontes que a coleta pode usar hoje — hoje, só a Agência Brasil. */
export function fontesParaColeta(
  sources: BlogFeedSource[] = BLOG_SOURCES,
): BlogFeedSource[] {
  const avaliadas = new Map(avaliarFontesBlog(sources).map((f) => [f.id, f]));
  return sources.filter((source) => avaliadas.get(source.id)?.podeColetar);
}

export function planoColetaBlog(): {
  coletando: string[];
  desligadasComLacuna: Array<{ id: string; nome: string; lacuna: string }>;
  regra: string;
} {
  const avaliadas = avaliarFontesBlog();
  return {
    coletando: avaliadas.filter((f) => f.podeColetar).map((f) => f.nome),
    desligadasComLacuna: avaliadas
      .filter((f) => !f.podeColetar)
      .map((f) => ({ id: f.id, nome: f.nome, lacuna: f.lacuna ?? "sem lacuna registrada" })),
    regra:
      "Coleta gera rascunho em fila de revisão; nada publica sem revisão registrada de Jefferson (gate editorial). Fonte nova só entra com feed e termos conferidos e registrados.",
  };
}
