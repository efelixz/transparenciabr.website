import {
  filtrarConteudosAprovados,
  lacunasDoFiltro,
  type ConteudoEntrada,
} from "./conteudo";
import {
  dataIsoValida,
  escaparXml,
  fonteHttpsUrl,
  slug,
  type Envelope,
} from "./tipos";

/**
 * Item 2 — Podcast diário.
 * - Roteiro gerado só de posts aprovados (modelo de entrada em conteudo.ts),
 *   com a fonte de cada item falada no roteiro.
 * - Áudio só com provedor configurado pelo coordenador; sem provedor, o
 *   episódio carrega lacuna honesta (roteiro existe, áudio não) — nunca um
 *   arquivo/URL inventado.
 * - Voz: apenas sintética genérica, declarada no roteiro. Imitação/clonagem
 *   de voz de pessoa real é recusada em código, mesmo se o provedor oferecer.
 * - Feed RSS 2.0 (+ iTunes) válido; enclosure só com áudio real (URL https,
 *   mime de áudio e tamanho em bytes conhecidos — sem inventar bytes).
 */

export interface SegmentoRoteiro {
  ordem: number;
  tipo: "abertura" | "item" | "encerramento";
  texto: string;
  fonteNome: string | null;
  fonteUrl: string | null;
}

export type AudioEpisodio =
  | { status: "lacuna"; motivo: string }
  | {
      status: "disponivel";
      url: string;
      mime: string;
      bytes: number | null;
      duracaoSegundos: number | null;
      provedor: string;
      voz: "sintetica_generica";
    };

export interface EpisodioPodcast {
  id: string;
  titulo: string;
  cidade: string | null;
  data: string;
  descricao: string;
  roteiro: SegmentoRoteiro[];
  /** Estimativa rotulada: palavras ÷ 150 ppm. Não é duração medida. */
  duracaoEstimadaSegundos: number;
  duracaoEstimativaRotulo: string;
  audio: AudioEpisodio;
  divulgacaoVoz: string;
}

export const DIVULGACAO_VOZ =
  "Narração por voz sintética genérica, sem imitar nenhuma pessoa real.";

export interface ProvedorAudioPodcast {
  nome: string;
  /** Só "sintetica_generica" é aceita; qualquer imitação é recusada. */
  vozTipo: string;
  gerarAudio: (roteiroTexto: string) => Promise<{
    url: string;
    mime: string;
    bytes?: number | null;
    duracaoSegundos?: number | null;
  }>;
}

export interface PodcastDados {
  episodio: EpisodioPodcast | null;
}

const palavras = (texto: string) => texto.split(/\s+/).filter(Boolean).length;

export function montarRoteiroPodcast(
  entradas: ConteudoEntrada[],
  opts: { cidade?: string | null; data: string; limite?: number },
): Envelope<PodcastDados> {
  const cidade = opts.cidade?.trim() || null;
  const lacunas: string[] = [];
  if (!dataIsoValida(opts.data)) lacunas.push("Informe a data do episódio (AAAA-MM-DD).");
  const filtro = filtrarConteudosAprovados(entradas, { cidade, limite: opts.limite ?? 8 });
  lacunas.push(...lacunasDoFiltro(filtro));
  if (!dataIsoValida(opts.data) || filtro.aprovados.length === 0) {
    if (dataIsoValida(opts.data) && filtro.aprovados.length === 0)
      lacunas.push("Nenhum post aprovado foi entregue pelo loader; nenhum episódio é gerado sem conteúdo aprovado.");
    return {
      status: "lacuna",
      fonte: "Posts aprovados entregues pelo loader (modelo de entrada)",
      fonteUrl: null,
      periodo: dataIsoValida(opts.data) ? opts.data : null,
      limitacoes: [DIVULGACAO_VOZ],
      lacunas,
      dados: { episodio: null },
    };
  }
  const roteiro: SegmentoRoteiro[] = [
    {
      ordem: 1,
      tipo: "abertura",
      texto: `Podcast diário${cidade ? ` de ${cidade}` : ""}, ${opts.data}. ${DIVULGACAO_VOZ} Só entram notícias já aprovadas, com a fonte de cada uma.`,
      fonteNome: null,
      fonteUrl: null,
    },
    ...filtro.aprovados.map((item, i) => ({
      ordem: i + 2,
      tipo: "item" as const,
      texto: `${item.titulo}. ${item.resumo} Fonte: ${item.fonteNome}.`,
      fonteNome: item.fonteNome,
      fonteUrl: item.fonteUrl,
    })),
    {
      ordem: filtro.aprovados.length + 2,
      tipo: "encerramento",
      texto: "Links das fontes estão na descrição do episódio. Até amanhã.",
      fonteNome: null,
      fonteUrl: null,
    },
  ];
  const totalPalavras = roteiro.reduce((s, seg) => s + palavras(seg.texto), 0);
  const episodio: EpisodioPodcast = {
    id: `podcast-${slug(cidade ?? "geral")}-${opts.data}`,
    titulo: `Podcast diário${cidade ? ` — ${cidade}` : ""} (${opts.data})`,
    cidade,
    data: opts.data,
    descricao: filtro.aprovados
      .map((i) => `${i.titulo} (Fonte: ${i.fonteNome} — ${i.fonteUrl})`)
      .join("\n"),
    roteiro,
    duracaoEstimadaSegundos: Math.max(1, Math.round((totalPalavras / 150) * 60)),
    duracaoEstimativaRotulo: "Estimativa por contagem de palavras (150 ppm); não é duração medida do áudio.",
    audio: {
      status: "lacuna",
      motivo: "Nenhum provedor de áudio configurado: o roteiro está pronto, o áudio ainda não foi gerado.",
    },
    divulgacaoVoz: DIVULGACAO_VOZ,
  };
  return {
    status: "parcial", // roteiro ok, áudio em lacuna até haver provedor
    fonte: "Posts aprovados entregues pelo loader (modelo de entrada)",
    fonteUrl: null,
    periodo: opts.data,
    limitacoes: [DIVULGACAO_VOZ, episodio.duracaoEstimativaRotulo],
    lacunas: [...lacunas, episodio.audio.status === "lacuna" ? episodio.audio.motivo : ""],
    dados: { episodio },
  };
}

/**
 * Gera o áudio do episódio SOMENTE com provedor configurado e voz sintética
 * genérica. Sem provedor, devolve o episódio com a lacuna (não chama nada).
 * Provedor que imita pessoa real, ou que devolve URL/mime inválidos, é
 * recusado e o episódio segue sem áudio, com o motivo registrado.
 */
export async function gerarAudioEpisodio(
  episodio: EpisodioPodcast,
  provedor?: ProvedorAudioPodcast | null,
): Promise<EpisodioPodcast> {
  if (!provedor) return episodio; // lacuna honesta já registrada
  if (provedor.vozTipo !== "sintetica_generica")
    return {
      ...episodio,
      audio: {
        status: "lacuna",
        motivo: `Provedor "${provedor.nome}" recusado: voz "${provedor.vozTipo}" não é aceita. Só voz sintética genérica; nunca imitar pessoa real.`,
      },
    };
  const texto = episodio.roteiro.map((s) => s.texto).join("\n\n");
  const resultado = await provedor.gerarAudio(texto);
  const url = fonteHttpsUrl(resultado?.url);
  const mime = resultado?.mime?.trim().toLowerCase() ?? "";
  if (!url || !mime.startsWith("audio/"))
    return {
      ...episodio,
      audio: {
        status: "lacuna",
        motivo: `Provedor "${provedor.nome}" devolveu áudio inválido (URL https/mime de áudio ausentes); episódio segue sem áudio.`,
      },
    };
  return {
    ...episodio,
    audio: {
      status: "disponivel",
      url,
      mime,
      bytes:
        typeof resultado.bytes === "number" && Number.isSafeInteger(resultado.bytes) && resultado.bytes > 0
          ? resultado.bytes
          : null,
      duracaoSegundos:
        typeof resultado.duracaoSegundos === "number" && resultado.duracaoSegundos > 0
          ? Math.round(resultado.duracaoSegundos)
          : null,
      provedor: provedor.nome,
      voz: "sintetica_generica",
    },
  };
}

const dataRfc822 = (iso: string) => new Date(`${iso}T12:00:00Z`).toUTCString();

/** Feed RSS 2.0 de áudio válido; sem episódios, canal vazio com a lacuna na descrição. */
export function gerarFeedRssPodcast(opts: {
  tituloFeed: string;
  descricaoFeed: string;
  linkSite: string;
  episodios: EpisodioPodcast[];
}): string {
  const link = fonteHttpsUrl(opts.linkSite) ?? "https://transparenciabr.website/";
  const itens = opts.episodios
    .filter((e) => dataIsoValida(e.data))
    .map((e) => {
      const enclosure =
        e.audio.status === "disponivel" && e.audio.bytes !== null
          ? `\n      <enclosure url="${escaparXml(e.audio.url)}" length="${e.audio.bytes}" type="${escaparXml(e.audio.mime)}"/>`
          : "";
      const notaAudio =
        e.audio.status === "lacuna"
          ? `\n      <!-- áudio em lacuna: ${escaparXml(e.audio.motivo)} -->`
          : e.audio.bytes === null
            ? "\n      <!-- enclosure omitido: tamanho do áudio em bytes desconhecido (não inventamos) -->"
            : "";
      return `    <item>
      <title>${escaparXml(e.titulo)}</title>
      <description>${escaparXml(`${e.descricao}\n${e.divulgacaoVoz}`)}</description>
      <pubDate>${dataRfc822(e.data)}</pubDate>
      <guid isPermaLink="false">${escaparXml(e.id)}</guid>${enclosure}${notaAudio}
    </item>`;
    })
    .join("\n");
  const descricao =
    opts.episodios.length === 0
      ? `${opts.descricaoFeed} (Lacuna: nenhum episódio aprovado publicado ainda.)`
      : opts.descricaoFeed;
  return `<?xml version="1.0" encoding="UTF-8"?>
<rss version="2.0" xmlns:itunes="http://www.itunes.com/dtds/podcast-1.0.dtd">
  <channel>
    <title>${escaparXml(opts.tituloFeed)}</title>
    <link>${escaparXml(link)}</link>
    <description>${escaparXml(descricao)}</description>
    <language>pt-BR</language>
${itens}
  </channel>
</rss>
`;
}
