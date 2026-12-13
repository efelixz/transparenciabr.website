import { describe, expect, it, vi } from "vitest";
import type { ConteudoEntrada } from "./conteudo";
import { gerarAudioEpisodio, gerarFeedRssPodcast, montarRoteiroPodcast } from "./podcast";

const post = (extra: Partial<ConteudoEntrada> = {}): ConteudoEntrada => ({
  id: "p1",
  titulo: "Prefeitura publica <relatório> & dados",
  resumo: "Resumo aprovado do post.",
  cidade: "Campinas",
  fonteNome: "Prefeitura de Campinas",
  fonteUrl: "https://www.campinas.sp.gov.br/noticia",
  status: "aprovado",
  ...extra,
});

describe("podcast diário", () => {
  it("roteiro só de aprovados, com fonte falada e divulgação de voz sintética", () => {
    const env = montarRoteiroPodcast(
      [post(), post({ id: "p2", status: "rejeitado", titulo: "Rejeitado" })],
      { cidade: "Campinas", data: "2026-12-13" },
    );
    const ep = env.dados.episodio!;
    expect(ep.roteiro.map((s) => s.tipo)).toEqual(["abertura", "item", "encerramento"]);
    expect(ep.roteiro[1].texto).toContain("Fonte: Prefeitura de Campinas");
    expect(ep.divulgacaoVoz).toMatch(/sem imitar/);
    expect(ep.duracaoEstimativaRotulo).toMatch(/Estimativa/);
    // Sem provedor: lacuna honesta, nenhum áudio inventado.
    expect(ep.audio.status).toBe("lacuna");
    expect(env.status).toBe("parcial");
  });

  it("sem post aprovado, nenhum episódio", () => {
    const env = montarRoteiroPodcast([post({ status: "rascunho" })], {
      cidade: "Campinas",
      data: "2026-12-13",
    });
    expect(env.status).toBe("lacuna");
    expect(env.dados.episodio).toBeNull();
  });

  it("áudio só com provedor de voz sintética genérica; imitação é recusada sem chamar", async () => {
    const ep = montarRoteiroPodcast([post()], { cidade: "Campinas", data: "2026-12-13" })
      .dados.episodio!;
    const imitador = vi.fn(async () => ({ url: "https://cdn.exemplo.com/a.mp3", mime: "audio/mpeg" }));
    const recusado = await gerarAudioEpisodio(ep, {
      nome: "clone-voz",
      vozTipo: "imitacao_pessoa_real",
      gerarAudio: imitador,
    });
    expect(recusado.audio.status).toBe("lacuna");
    expect(imitador).not.toHaveBeenCalled();

    const ok = await gerarAudioEpisodio(ep, {
      nome: "tts-generico",
      vozTipo: "sintetica_generica",
      gerarAudio: async () => ({
        url: "https://cdn.exemplo.com/ep.mp3",
        mime: "audio/mpeg",
        bytes: 123_456,
        duracaoSegundos: 61.4,
      }),
    });
    expect(ok.audio).toMatchObject({ status: "disponivel", voz: "sintetica_generica", bytes: 123_456 });

    const invalido = await gerarAudioEpisodio(ep, {
      nome: "tts-generico",
      vozTipo: "sintetica_generica",
      gerarAudio: async () => ({ url: "http://inseguro.exemplo.com/a.mp3", mime: "text/html" }),
    });
    expect(invalido.audio.status).toBe("lacuna");
  });

  it("RSS válido, escapado, enclosure só com áudio e bytes conhecidos", async () => {
    const ep = montarRoteiroPodcast([post()], { cidade: "Campinas", data: "2026-12-13" })
      .dados.episodio!;
    const semAudio = gerarFeedRssPodcast({
      tituloFeed: "Podcast <diário>",
      descricaoFeed: "Descrição",
      linkSite: "https://transparenciabr.website/",
      episodios: [ep],
    });
    expect(semAudio).toContain('<rss version="2.0"');
    expect(semAudio).toContain("Podcast &lt;diário&gt;");
    expect(semAudio).not.toContain("<enclosure");
    expect(semAudio).toContain("áudio em lacuna");
    expect(semAudio).toMatch(/<pubDate>[A-Z][a-z]{2}, 13 Dec 2026/);

    const comAudio = await gerarAudioEpisodio(ep, {
      nome: "tts",
      vozTipo: "sintetica_generica",
      gerarAudio: async () => ({ url: "https://cdn.exemplo.com/ep.mp3", mime: "audio/mpeg", bytes: 999 }),
    });
    const feed = gerarFeedRssPodcast({
      tituloFeed: "Podcast",
      descricaoFeed: "Descrição",
      linkSite: "https://transparenciabr.website/",
      episodios: [comAudio],
    });
    expect(feed).toContain('<enclosure url="https://cdn.exemplo.com/ep.mp3" length="999" type="audio/mpeg"/>');

    const vazio = gerarFeedRssPodcast({
      tituloFeed: "Podcast",
      descricaoFeed: "Descrição",
      linkSite: "https://transparenciabr.website/",
      episodios: [],
    });
    expect(vazio).toContain("Lacuna: nenhum episódio");
    expect(vazio).not.toContain("<item>");
  });
});
