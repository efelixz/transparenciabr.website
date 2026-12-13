import type { Express, Request, RequestHandler, Response } from "express";
import { z } from "zod";
import type { ConteudoEntrada } from "./conteudo";
import { gerarEdicaoNewsletter } from "./newsletter";
import { montarMapaObras, type ObraEntrada } from "./obras";
import {
  gerarAudioEpisodio,
  gerarFeedRssPodcast,
  montarRoteiroPodcast,
  type ProvedorAudioPodcast,
} from "./podcast";
import {
  compararSalariosCargos,
  type RegistroSalarioCargo,
  type ReguaSalarial,
} from "./salariosCargos";
import type { Envelope } from "./tipos";
import { gerarVideoCurto } from "./videoCurto";

/**
 * Lista 3 · Rodada 1 — rotas prontas; coordenador monta com UMA chamada:
 *
 *   import { registerLista3Rodada1Routes } from "./lista3/rodada1/routes";
 *   registerLista3Rodada1Routes(app, { ...loaders });
 *
 * Sem loader, cada leitura responde 200 com status "lacuna" explícita —
 * nunca número inventado, nunca 500. Parâmetro inválido = 400; falha de
 * loader = 502 genérico. Nenhuma rota envia e-mail, publica ou gera áudio
 * sem provedor configurado (gerarAudio=1 + provedor nas deps).
 * Envelope: { status, fonte, fonteUrl, periodo, limitacoes, lacunas, dados, coletadoEm }
 */
export interface Lista3Rodada1Deps {
  /** Só conteúdo já aprovado editorialmente, no modelo de conteudo.ts. */
  carregarConteudosAprovados?: (q: {
    cidade?: string | null;
    data?: string | null;
  }) => Promise<ConteudoEntrada[]>;
  /** Obras com fonte oficial (modelo de obras.ts). */
  carregarObrasCidade?: (q: { cidade: string; uf?: string | null }) => Promise<ObraEntrada[]>;
  /** Salários de cargos com fonte oficial (modelo de salariosCargos.ts). */
  carregarSalariosCargos?: (q: {
    periodo?: string | null;
    municipio?: string | null;
  }) => Promise<RegistroSalarioCargo[]>;
  /** Provedor de áudio (voz sintética genérica). Sem ele, áudio = lacuna. */
  provedorAudioPodcast?: ProvedorAudioPodcast;
  /** URL pública do site para o feed RSS. */
  linkSite?: string;
  hoje?: () => string;
}

function responder<T>(res: Response, env: Envelope<T>) {
  res.json({ ...env, coletadoEm: new Date().toISOString() });
}
const invalido = (res: Response, erro: z.ZodError) =>
  res.status(400).json({ erro: "Parâmetros inválidos", detalhes: erro.issues.map((i) => i.message) });
const indisponivel = (res: Response) =>
  res.status(502).json({ erro: "Fonte oficial/base indisponível no momento; tente novamente." });

const dataRe = /^\d{4}-\d{2}-\d{2}$/;
const cidadeDataQuery = z.object({
  cidade: z.string().trim().min(2).max(120),
  data: z.string().regex(dataRe),
});
const podcastQuery = z.object({
  cidade: z.string().trim().min(2).max(120).optional(),
  data: z.string().regex(dataRe),
  gerarAudio: z.enum(["0", "1"]).optional(),
});
const feedQuery = z.object({
  cidade: z.string().trim().min(2).max(120).optional(),
  data: z.string().regex(dataRe).optional(),
});
const videoQuery = z.object({
  cidade: z.string().trim().min(2).max(120).optional(),
  data: z.string().regex(dataRe).optional(),
  id: z.string().trim().min(1).max(200).optional(),
});
const obrasQuery = z.object({
  cidade: z.string().trim().min(2).max(120),
  uf: z.string().regex(/^[A-Za-z]{2}$/).optional(),
});
const salariosQuery = z.object({
  periodo: z.string().regex(/^\d{4}-\d{2}$/).optional(),
  municipio: z.string().trim().min(2).max(120).optional(),
  regua: z
    .enum(["subsidio_bruto_mensal", "remuneracao_bruta_mensal", "remuneracao_liquida_mensal"])
    .optional(),
});

export function registerLista3Rodada1Routes(
  app: Pick<Express, "get">,
  deps: Lista3Rodada1Deps = {},
): void {
  const hoje = () => deps.hoje?.() ?? new Date().toISOString().slice(0, 10);
  const conteudos = async (cidade?: string | null, data?: string | null) =>
    deps.carregarConteudosAprovados
      ? deps.carregarConteudosAprovados({ cidade: cidade ?? null, data: data ?? null })
      : [];

  const newsletter: RequestHandler = async (req: Request, res: Response) => {
    const parsed = cidadeDataQuery.safeParse(req.query);
    if (!parsed.success) return invalido(res, parsed.error);
    try {
      responder(
        res,
        gerarEdicaoNewsletter(await conteudos(parsed.data.cidade, parsed.data.data), parsed.data),
      );
    } catch { indisponivel(res); }
  };

  const podcast: RequestHandler = async (req: Request, res: Response) => {
    const parsed = podcastQuery.safeParse(req.query);
    if (!parsed.success) return invalido(res, parsed.error);
    try {
      const env = montarRoteiroPodcast(
        await conteudos(parsed.data.cidade ?? null, parsed.data.data),
        { cidade: parsed.data.cidade ?? null, data: parsed.data.data },
      );
      // Áudio só sob pedido explícito E com provedor configurado.
      if (parsed.data.gerarAudio === "1" && env.dados.episodio) {
        env.dados.episodio = await gerarAudioEpisodio(env.dados.episodio, deps.provedorAudioPodcast);
        if (env.dados.episodio.audio.status === "disponivel") {
          env.status = env.lacunas.length > 1 ? "parcial" : "ok";
          env.lacunas = env.lacunas.filter((l) => !/provedor de áudio/i.test(l));
        } else if (env.dados.episodio.audio.status === "lacuna") {
          env.lacunas = [...env.lacunas, env.dados.episodio.audio.motivo];
        }
      }
      responder(res, env);
    } catch { indisponivel(res); }
  };

  const feed: RequestHandler = async (req: Request, res: Response) => {
    const parsed = feedQuery.safeParse(req.query);
    if (!parsed.success) return invalido(res, parsed.error);
    try {
      const data = parsed.data.data ?? hoje();
      const env = montarRoteiroPodcast(await conteudos(parsed.data.cidade ?? null, data), {
        cidade: parsed.data.cidade ?? null,
        data,
      });
      const xml = gerarFeedRssPodcast({
        tituloFeed: `Podcast diário — TransparênciaBR${parsed.data.cidade ? ` (${parsed.data.cidade})` : ""}`,
        descricaoFeed:
          "Episódio diário só de notícias aprovadas, com fonte. Narração por voz sintética genérica, sem imitar pessoa real.",
        linkSite: deps.linkSite ?? "https://transparenciabr.website/",
        episodios: env.dados.episodio ? [env.dados.episodio] : [],
      });
      res.set("Content-Type", "application/rss+xml; charset=utf-8");
      res.send(xml);
    } catch { indisponivel(res); }
  };

  const escolherVideo = async (q: z.infer<typeof videoQuery>) => {
    const lista = await conteudos(q.cidade ?? null, q.data ?? null);
    const entrada = q.id ? lista.find((c) => c.id === q.id) : lista[0];
    return gerarVideoCurto(entrada ?? null);
  };

  const video: RequestHandler = async (req: Request, res: Response) => {
    const parsed = videoQuery.safeParse(req.query);
    if (!parsed.success) return invalido(res, parsed.error);
    try { responder(res, await escolherVideo(parsed.data)); } catch { indisponivel(res); }
  };

  const videoSvg: RequestHandler = async (req: Request, res: Response) => {
    const parsed = videoQuery.safeParse(req.query);
    if (!parsed.success) return invalido(res, parsed.error);
    try {
      const env = await escolherVideo(parsed.data);
      if (!env.dados.video) return responder(res, env); // lacuna explícita em JSON
      res.set("Content-Type", "image/svg+xml; charset=utf-8");
      res.send(env.dados.video.svg);
    } catch { indisponivel(res); }
  };

  const obras: RequestHandler = async (req: Request, res: Response) => {
    const parsed = obrasQuery.safeParse(req.query);
    if (!parsed.success) return invalido(res, parsed.error);
    try {
      const entradas = deps.carregarObrasCidade
        ? await deps.carregarObrasCidade({ cidade: parsed.data.cidade, uf: parsed.data.uf ?? null })
        : [];
      const env = montarMapaObras(entradas, { cidade: parsed.data.cidade, hoje: hoje() });
      if (!deps.carregarObrasCidade)
        env.lacunas.unshift("Loader de obras ainda não ligado: nenhuma fonte oficial de obras foi consultada nesta rota.");
      responder(res, env);
    } catch { indisponivel(res); }
  };

  const salarios: RequestHandler = async (req: Request, res: Response) => {
    const parsed = salariosQuery.safeParse(req.query);
    if (!parsed.success) return invalido(res, parsed.error);
    try {
      const registros = deps.carregarSalariosCargos
        ? await deps.carregarSalariosCargos({
            periodo: parsed.data.periodo ?? null,
            municipio: parsed.data.municipio ?? null,
          })
        : [];
      const env = compararSalariosCargos(registros, {
        periodoReferencia: parsed.data.periodo ?? null,
        reguaReferencia: (parsed.data.regua as ReguaSalarial | undefined) ?? null,
        municipio: parsed.data.municipio ?? null,
      });
      if (!deps.carregarSalariosCargos)
        env.lacunas.unshift("Loader de salários de cargos ainda não ligado: nenhuma fonte oficial foi consultada nesta rota.");
      responder(res, env);
    } catch { indisponivel(res); }
  };

  app.get("/api/lista3/rodada1/newsletter/edicao", newsletter);
  app.get("/api/lista3/rodada1/podcast/episodio", podcast);
  app.get("/api/lista3/rodada1/podcast/feed.xml", feed);
  app.get("/api/lista3/rodada1/video-curto", video);
  app.get("/api/lista3/rodada1/video-curto.svg", videoSvg);
  app.get("/api/lista3/rodada1/obras", obras);
  app.get("/api/lista3/rodada1/salarios-cargos", salarios);
}
