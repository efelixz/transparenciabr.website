import { mkdirSync, mkdtempSync, writeFileSync } from "node:fs";
import { tmpdir } from "node:os";
import path from "node:path";
import { describe, expect, it } from "vitest";
import { arquivoPrerenderizado } from "./seo-prerender";

function distCom(rotas: string[]): string {
  const dist = mkdtempSync(path.join(tmpdir(), "prerender-"));
  writeFileSync(path.join(dist, "index.html"), "home");
  for (const rota of rotas) {
    mkdirSync(path.join(dist, rota), { recursive: true });
    writeFileSync(path.join(dist, rota, "index.html"), rota);
  }
  return dist;
}

describe("arquivoPrerenderizado", () => {
  it("rota pública estática serve o HTML dela, com ou sem barra final", () => {
    const dist = distCom(["politicos", "votacoes"]);
    expect(arquivoPrerenderizado(dist, "/politicos")).toBe(path.join(dist, "politicos", "index.html"));
    expect(arquivoPrerenderizado(dist, "/politicos/")).toBe(path.join(dist, "politicos", "index.html"));
  });

  it("alias serve o HTML da rota canônica", () => {
    const dist = distCom(["votacoes"]);
    expect(arquivoPrerenderizado(dist, "/votacao")).toBe(path.join(dist, "votacoes", "index.html"));
  });

  it("dinâmica, admin, API, 404 e home não têm pré-render", () => {
    const dist = distCom(["politicos", "admin"]);
    expect(arquivoPrerenderizado(dist, "/politicos/algum-slug")).toBeNull();
    expect(arquivoPrerenderizado(dist, "/admin")).toBeNull();
    expect(arquivoPrerenderizado(dist, "/api/politicos")).toBeNull();
    expect(arquivoPrerenderizado(dist, "/rota-que-nao-existe")).toBeNull();
    expect(arquivoPrerenderizado(dist, "/")).toBeNull();
  });

  it("sem arquivo gerado (build antigo), cai para o fallback da SPA", () => {
    const dist = distCom([]);
    expect(arquivoPrerenderizado(dist, "/politicos")).toBeNull();
  });
});
