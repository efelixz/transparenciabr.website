import { describe, expect, it } from "vitest";
import { canonicalJson, renderDossierPdf, sha256Hex } from "./pdf";

const payload = {
  title: "Dossiê de teste",
  sections: [{ heading: "Fatos", paragraphs: ["Registro de exemplo."] }],
  sources: ["https://example.org/fonte"],
};

describe("renderDossierPdf", () => {
  it("produces a PDF whose file hash matches the bytes returned", async () => {
    const result = await renderDossierPdf(payload, new Date("2026-12-08T12:00:00Z"));
    expect(result.pdf.subarray(0, 5).toString("latin1")).toBe("%PDF-");
    expect(result.pdfSha256).toBe(sha256Hex(result.pdf));
    expect(result.payloadSha256).toBe(sha256Hex(canonicalJson(payload)));
    expect(result.generatedAt).toBe("2026-12-08T12:00:00.000Z");
  });

  it("changes the content hash when the content changes", async () => {
    const a = await renderDossierPdf(payload);
    const b = await renderDossierPdf({ ...payload, title: "Outro título" });
    expect(a.payloadSha256).not.toBe(b.payloadSha256);
  });
});

describe("canonicalJson", () => {
  it("orders object keys so equal content gives equal hashes", () => {
    expect(canonicalJson({ b: 1, a: { d: 2, c: 3 } })).toBe('{"a":{"c":3,"d":2},"b":1}');
  });
});
