import { describe, expect, it } from "vitest";
import { buildVoteCardSvg, escapeXml, wrapText } from "./rodada4-vote-card";

const input = {
  politicianName: "Maria Exemplo",
  politicianDetail: "Deputada federal · XX/SP",
  matterLabel: "PL 1234/2025",
  matterSummary: "Ementa fiel registrada na fonte oficial.",
  vote: "Sim",
  voteDate: "2025-03-12",
  sourceName: "Câmara dos Deputados",
  sourceUrl: "https://www.camara.leg.br",
};

describe("buildVoteCardSvg", () => {
  it("gera SVG 1200x630 com político, matéria, voto, data e fonte no rodapé", () => {
    const result = buildVoteCardSvg(input);
    expect(result.ok).toBe(true);
    if (!result.ok) return;
    expect(result.svg).toContain('width="1200" height="630"');
    expect(result.svg).toContain("Maria Exemplo");
    expect(result.svg).toContain("PL 1234/2025");
    expect(result.svg).toContain("Voto: Sim");
    expect(result.svg).toContain("12 de março de 2025");
    expect(result.svg).toContain("Fonte: Câmara dos Deputados");
    expect(result.altText).toContain('votou "Sim"');
    expect(result.fileName).toBe("como-votou-maria-exemplo-pl-1234-2025-2025-03-12.svg");
  });

  it("recusa gerar sem dado obrigatório em vez de inventar", () => {
    const result = buildVoteCardSvg({ ...input, vote: "", sourceName: "" });
    expect(result).toEqual({ ok: false, missing: ["vote", "sourceName"] });
  });

  it("escapa texto e descarta URL não-http(s)", () => {
    const result = buildVoteCardSvg({
      ...input,
      politicianName: '<script>alert("x")</script>',
      sourceUrl: "javascript:alert(1)",
    });
    expect(result.ok).toBe(true);
    if (!result.ok) return;
    expect(result.svg).not.toContain("<script>");
    expect(result.svg).toContain("&lt;script&gt;");
    expect(result.svg).not.toContain("javascript:");
  });

  it("escapeXml e wrapText são determinísticos", () => {
    expect(escapeXml(`a & b <c> "d"`)).toBe("a &amp; b &lt;c&gt; &quot;d&quot;");
    expect(wrapText("um dois três quatro", 7, 2)).toEqual(["um dois", "três…"]);
  });
});
