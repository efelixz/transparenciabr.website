import { createHash } from "node:crypto";
import PDFDocument from "pdfkit";

export interface DossierSection {
  heading: string;
  paragraphs: string[];
}

export interface DossierPayload {
  title: string;
  sections: DossierSection[];
  sources: string[];
}

export interface RenderedDossier {
  pdf: Buffer;
  payloadSha256: string;
  pdfSha256: string;
  generatedAt: string;
}

export function canonicalJson(value: unknown): string {
  if (value === null || typeof value !== "object") return JSON.stringify(value);
  if (Array.isArray(value)) return `[${value.map(canonicalJson).join(",")}]`;
  const entries = Object.keys(value as Record<string, unknown>)
    .sort()
    .map((key) => `${JSON.stringify(key)}:${canonicalJson((value as Record<string, unknown>)[key])}`);
  return `{${entries.join(",")}}`;
}

export function sha256Hex(data: string | Buffer): string {
  return createHash("sha256").update(data).digest("hex");
}

/**
 * Gera o PDF do dossiê. O hash do conteúdo (payload) é impresso no próprio documento;
 * o hash do arquivo inteiro é calculado depois e guardado junto com ele, para evitar
 * a circularidade de um arquivo que contém o próprio hash.
 */
export async function renderDossierPdf(payload: DossierPayload, now: Date = new Date()): Promise<RenderedDossier> {
  const payloadSha256 = sha256Hex(canonicalJson(payload));
  const generatedAt = now.toISOString();
  const pdf = await new Promise<Buffer>((resolve, reject) => {
    const doc = new PDFDocument({ size: "A4", margin: 56, info: { Title: payload.title, Creator: "TRANSPARÊNCIABR" } });
    const chunks: Buffer[] = [];
    doc.on("data", (chunk: Buffer) => chunks.push(chunk));
    doc.on("end", () => resolve(Buffer.concat(chunks)));
    doc.on("error", reject);

    doc.font("Helvetica-Bold").fontSize(16).text(payload.title, { align: "left" });
    doc.moveDown(0.5);
    doc.font("Helvetica").fontSize(9).fillColor("#444444")
      .text(`Gerado em ${generatedAt}`)
      .text(`SHA-256 do conteúdo: ${payloadSha256}`);
    doc.moveDown(1);

    for (const section of payload.sections) {
      doc.fillColor("#000000").font("Helvetica-Bold").fontSize(12).text(section.heading);
      doc.moveDown(0.3);
      doc.font("Helvetica").fontSize(10.5);
      for (const paragraph of section.paragraphs) {
        doc.text(paragraph, { align: "left" });
        doc.moveDown(0.4);
      }
      doc.moveDown(0.6);
    }

    if (payload.sources.length > 0) {
      doc.font("Helvetica-Bold").fontSize(12).text("Fontes");
      doc.moveDown(0.3);
      doc.font("Helvetica").fontSize(9.5);
      for (const source of payload.sources) doc.text(source);
    }
    doc.end();
  });
  return { pdf, payloadSha256, pdfSha256: sha256Hex(pdf), generatedAt };
}
