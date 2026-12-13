import { describe, expect, it } from "vitest";
import type { ConteudoEntrada } from "./conteudo";
import { gerarVideoCurto } from "./videoCurto";

const noticia = (extra: Partial<ConteudoEntrada> = {}): ConteudoEntrada => ({
  id: "v1",
  titulo: 'Obra <script>alert("x")</script> é entregue',
  resumo: "Resumo & detalhes da notícia aprovada.",
  cidade: "Campinas",
  fonteNome: "Prefeitura de Campinas",
  fonteUrl: "https://www.campinas.sp.gov.br/noticia",
  status: "aprovado",
  ...extra,
});

describe("vídeo curto do dia", () => {
  it("roteiro em cenas com fonte visível e SVG escapado, sem referência externa", () => {
    const env = gerarVideoCurto(noticia());
    const video = env.dados.video!;
    expect(env.status).toBe("ok");
    expect(video.cenas).toHaveLength(3);
    expect(video.cenas[2].textoNaTela).toContain("Fonte: Prefeitura de Campinas");
    expect(video.svg).toContain('width="1080" height="1920"');
    expect(video.svg).toContain("Fonte: Prefeitura de Campinas");
    expect(video.svg).toContain("www.campinas.sp.gov.br");
    expect(video.svg).not.toContain("<script>alert");
    expect(video.svg).toContain("&lt;script&gt;");
    expect(video.svg).not.toMatch(/href=|xlink:href|<image/);
    expect(video.svg).toContain("prefers-reduced-motion");
  });

  it("recusa sem fonte, sem título ou sem aprovação", () => {
    for (const entrada of [
      noticia({ fonteUrl: "" }),
      noticia({ fonteNome: "" }),
      noticia({ titulo: "  " }),
      noticia({ status: "em_revisao" }),
      null,
    ]) {
      const env = gerarVideoCurto(entrada);
      expect(env.status).toBe("lacuna");
      expect(env.dados.video).toBeNull();
      expect(env.lacunas[0]).toBeTruthy();
    }
  });
});
