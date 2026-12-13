import { describe, expect, it } from "vitest";
import { safeHref, safeImageSrc } from "./safe-url";

describe("safeHref (XSS via URL armazenada)", () => {
  it("bloqueia esquemas executáveis e disfarces", () => {
    for (const url of [
      "javascript:alert(1)",
      "JaVaScRiPt:alert(1)",
      " javascript:alert(1)",
      "\u0001javascript:alert(1)",
      "java\tscript:alert(1)",
      "data:text/html,<script>alert(1)</script>",
      "vbscript:msgbox(1)",
      "//evil.example/phish",
      "/\\evil.example",
      "https://user:pass@example.com/",
      "mailto:a@b.example",
      "",
      null,
      42,
      { href: "https://example.com" },
    ]) {
      expect(safeHref(url)).toBeUndefined();
    }
  });

  it("mantém http(s) público, caminho interno e âncora", () => {
    expect(safeHref("https://www.camara.leg.br/x?y=1")).toBe("https://www.camara.leg.br/x?y=1");
    expect(safeHref("http://example.com/a")).toBe("http://example.com/a");
    expect(safeHref("/politicos/fulano")).toBe("/politicos/fulano");
    expect(safeHref("#fontes")).toBe("#fontes");
  });
});

describe("safeImageSrc", () => {
  it("só https sem credenciais ou caminho interno", () => {
    expect(safeImageSrc("https://example.com/foto.jpg")).toBe("https://example.com/foto.jpg");
    expect(safeImageSrc("/api/politicos/x/foto")).toBe("/api/politicos/x/foto");
    for (const url of [
      "javascript:alert(1)",
      "data:image/svg+xml,<svg onload=alert(1)>",
      "http://example.com/foto.jpg",
      "https://user:pass@example.com/foto.jpg",
      "//evil.example/foto.jpg",
    ]) {
      expect(safeImageSrc(url)).toBeUndefined();
    }
  });
});
