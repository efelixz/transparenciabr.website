/**
 * Lista 5, Rodada 1, item 2 — orçamento de bundle com teste que falha
 * se estourar. A medição de verdade roda no build
 * (`node scripts/medir-bundle.mjs dist/spa`, saída 1 fora do orçamento);
 * aqui a lógica é exercitada com dist de mentira em diretório temporário
 * e os tetos do script são conferidos contra ORCAMENTO_BUNDLE (Lista 4).
 */
import { randomBytes } from "node:crypto";
import { mkdtempSync, mkdirSync, rmSync, writeFileSync } from "node:fs";
import { tmpdir } from "node:os";
import path from "node:path";
import { afterEach, describe, expect, it } from "vitest";
import { medirBundle, ORCAMENTO } from "../../../scripts/medir-bundle.mjs";
import { ORCAMENTO_BUNDLE } from "../../lista4/rodada4/desempenho";

const dirs: string[] = [];
afterEach(() => {
  for (const dir of dirs.splice(0)) rmSync(dir, { recursive: true, force: true });
});

/** Conteúdo incompressível, para o gzip acompanhar o tamanho pedido. */
function conteudo(bytes: number): Buffer {
  return randomBytes(bytes);
}

function distDeMentira(arquivos: Record<string, Buffer | string>): string {
  const dir = mkdtempSync(path.join(tmpdir(), "medir-bundle-"));
  dirs.push(dir);
  mkdirSync(path.join(dir, "assets"), { recursive: true });
  writeFileSync(path.join(dir, "offline.html"), "<html>offline</html>");
  writeFileSync(path.join(dir, "manifest.json"), "{}");
  for (const [nome, conteudoArquivo] of Object.entries(arquivos)) {
    writeFileSync(path.join(dir, nome), conteudoArquivo);
  }
  return dir;
}

const indexCom = (...refs: string[]) =>
  `<!doctype html><html><head>${refs
    .map((ref) =>
      ref.endsWith(".css")
        ? `<link rel="stylesheet" href="${ref}">`
        : `<script type="module" src="${ref}"></script>`,
    )
    .join("")}</head><body></body></html>`;

describe("orçamento de bundle (Lista 5, Rodada 1)", () => {
  it("tetos do script espelham ORCAMENTO_BUNDLE da Lista 4", () => {
    expect(ORCAMENTO.cargaInicialGzipMaxBytes).toBe(ORCAMENTO_BUNDLE.cargaInicialGzipMaxBytes);
    expect(ORCAMENTO.chunkUnicoGzipMaxBytes).toBe(ORCAMENTO_BUNDLE.chunkUnicoGzipMaxBytes);
    expect(ORCAMENTO.precacheMaxBytes).toBe(ORCAMENTO_BUNDLE.precacheMaxBytes);
  });

  it("carga inicial enxuta fica dentro do orçamento", () => {
    const dir = distDeMentira({
      "index.html": indexCom("/assets/index-abc12345.js", "/assets/index-abc12345.css"),
      "assets/index-abc12345.js": conteudo(50_000),
      "assets/index-abc12345.css": conteudo(10_000),
      "assets/rota-lazy-abc12345.js": conteudo(80_000),
    });
    const resultado = medirBundle(dir);
    expect(resultado.dentroDoOrcamento).toBe(true);
    expect(resultado.excedentes).toEqual([]);
    expect(resultado.totalInicialGzipBytes).toBeLessThan(ORCAMENTO.cargaInicialGzipMaxBytes);
    // Chunk lazy não entra na carga inicial, mas entra no teto por chunk.
    expect(resultado.cargaInicial.map((a) => a.nome)).not.toContain("assets/rota-lazy-abc12345.js");
    expect(resultado.maiorChunk?.nome).toBe("assets/rota-lazy-abc12345.js");
  });

  it("falha quando a carga inicial estoura o orçamento", () => {
    const dir = distDeMentira({
      "index.html": indexCom("/assets/index-abc12345.js", "/assets/vendor-abc12345.js"),
      "assets/index-abc12345.js": conteudo(140_000),
      "assets/vendor-abc12345.js": conteudo(140_000),
    });
    const resultado = medirBundle(dir);
    expect(resultado.dentroDoOrcamento).toBe(false);
    expect(resultado.excedentes.join(" ")).toContain("carga inicial");
  });

  it("falha quando um chunk único estoura o teto, mesmo fora da carga inicial", () => {
    const dir = distDeMentira({
      "index.html": indexCom("/assets/index-abc12345.js"),
      "assets/index-abc12345.js": conteudo(10_000),
      "assets/grafico-abc12345.js": conteudo(160_000),
    });
    const resultado = medirBundle(dir);
    expect(resultado.dentroDoOrcamento).toBe(false);
    expect(resultado.excedentes.join(" ")).toContain("grafico-abc12345.js");
  });

  it("sem index.html, a medição recusa em vez de inventar número", () => {
    const dir = distDeMentira({ "assets/index-abc12345.js": conteudo(1_000) });
    expect(() => medirBundle(dir)).toThrow(/index\.html não encontrado/);
  });
});
