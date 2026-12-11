import fs from "node:fs";
import path from "node:path";
import type { RequestHandler } from "express";
import { z } from "zod";
import { getPgPool } from "../postgres/client";
import { CEILING_CENTS, CEILING_REFERENCE, TRIAGE_CAVEAT, evaluateRemuneration } from "../supersalary/ceiling";
import { SPHERES } from "../supersalary/parse";
import { simulatePolicy } from "../simulator/policy-simulator";
import { REVENUE_ACCOUNT, REVENUE_COLUMN, REVENUE_SOURCE, validateBaselineQuery, type RevenueBaseline } from "../fiscal/revenueBaseline";
import { runSwarm, type ReferenceEntry, type RemunerationInput } from "../agents/swarm";
import { renderDossierPdf, type DossierPayload } from "../dossier-export/pdf";
import { isValidE164, isValidEmail, maskEmail, maskPhone, sendDossierEmail, sendDossierWhatsapp, type DispatchResult } from "../dispatch/channels";

const SOURCE_NOTE = "Remunerações de servidores públicos conforme as bases oficiais importadas. Dados publicados não indicam irregularidade por si só.";

/* ---------- F03: supersalários (público) ---------- */

const supersalaryQuery = z.object({
  period: z.string().regex(/^\d{4}-(0[1-9]|1[0-2])$/).optional(),
  sphere: z.enum(SPHERES).optional(),
  onlyAboveCeiling: z.enum(["true", "false"]).default("false"),
  page: z.coerce.number().int().min(1).max(10000).default(1),
  pageSize: z.coerce.number().int().min(1).max(100).default(20),
});

export const getSupersalaries: RequestHandler = async (req, res, next) => {
  const parsed = supersalaryQuery.safeParse(req.query);
  if (!parsed.success) {
    res.status(400).json({ error: "Filtros de remuneração inválidos." });
    return;
  }
  const { period, sphere, onlyAboveCeiling, page, pageSize } = parsed.data;
  const params: unknown[] = [];
  const filters: string[] = [];
  if (period) { params.push(period); filters.push(`period = $${params.length}`); }
  if (sphere) { params.push(sphere); filters.push(`sphere = $${params.length}`); }
  if (onlyAboveCeiling === "true") filters.push(`(gross_cents + indemnity_cents) > ${CEILING_CENTS}`);
  const where = filters.length ? `WHERE ${filters.join(" AND ")}` : "";
  try {
    const pool = getPgPool();
    const [count, rows] = await Promise.all([
      pool.query(`SELECT count(*)::int AS total FROM remuneration_records ${where}`, params),
      pool.query(
        `SELECT period, sphere, organization, person_name AS "personName", role_title AS "roleTitle",
                gross_cents::bigint AS "grossCents", indemnity_cents::bigint AS "indemnityCents", source_url AS "sourceUrl"
           FROM remuneration_records ${where}
          ORDER BY (gross_cents + indemnity_cents) DESC, period DESC, person_name
          LIMIT $${params.length + 1} OFFSET $${params.length + 2}`,
        [...params, pageSize, (page - 1) * pageSize],
      ),
    ]);
    const items = rows.rows.map((row: any) => ({
      ...row,
      grossCents: Number(row.grossCents),
      indemnityCents: Number(row.indemnityCents),
      evaluation: evaluateRemuneration({ grossCents: Number(row.grossCents), indemnityCents: Number(row.indemnityCents) }),
    }));
    const total = count.rows[0].total as number;
    res.json({
      ceiling: { cents: CEILING_CENTS, reference: CEILING_REFERENCE },
      items,
      pagination: { page, pageSize, total, totalPages: Math.max(1, Math.ceil(total / pageSize)) },
      note: SOURCE_NOTE,
      caveat: TRIAGE_CAVEAT,
    });
  } catch (error) {
    next(error);
  }
};

/* ---------- F04: simulador (público, sem banco) ---------- */

const simulatorBody = z.object({
  annualDeviationBrl: z.number().min(0).max(1e12),
  recoveryRatePct: z.number().min(0).max(100),
  implementationCostBrl: z.number().min(0).max(1e12),
  years: z.number().int().min(1).max(10),
  annualGrowthPct: z.number().min(-50).max(100),
  institutionalResistancePct: z.number().min(0).max(100).optional(),
  annualComplianceCostBrl: z.number().min(0).max(1e12).optional(),
});

export const postSimulator: RequestHandler = (req, res) => {
  const parsed = simulatorBody.safeParse(req.body);
  if (!parsed.success) {
    res.status(400).json({ error: "Premissas inválidas. Confira os limites de cada campo." });
    return;
  }
  res.json(simulatePolicy(parsed.data));
};

/* ---------- R04: receita-base do estado (público, a partir do RREO carregado) ---------- */

const baselineQuery = z.object({
  ibge: z.coerce.number().int(),
  year: z.coerce.number().int(),
  period: z.coerce.number().int(),
});

export const getRevenueBaseline: RequestHandler = async (req, res, next) => {
  const parsed = baselineQuery.safeParse(req.query);
  if (!parsed.success) { res.status(400).json({ error: "Parâmetros inválidos." }); return; }
  const { ibge: ibgeCode, year, period } = parsed.data;
  try {
    validateBaselineQuery({ ibgeCode, year, period });
  } catch (error) {
    res.status(400).json({ error: (error as Error).message });
    return;
  }
  try {
    const rows = await getPgPool().query(
      `SELECT valor::float8 AS valor FROM siconfi_rreo_lines
        WHERE ibge_code = $1 AND exercicio = $2 AND periodo = $3 AND anexo = 'RREO-Anexo 01'
          AND cod_conta = $4 AND coluna = $5 LIMIT 1`,
      [ibgeCode, year, period, REVENUE_ACCOUNT, REVENUE_COLUMN],
    );
    if (rows.rows.length === 0 || rows.rows[0].valor === null) {
      res.status(404).json({ error: "Receita não encontrada para este estado, ano e bimestre." });
      return;
    }
    const baseline: RevenueBaseline = { ibgeCode, year, period, revenueBrl: rows.rows[0].valor, source: REVENUE_SOURCE };
    res.json(baseline);
  } catch (error) {
    next(error);
  }
};

/* ---------- F02: agentes (administrador) ---------- */

const agentBody = z.object({
  period: z.string().regex(/^\d{4}-(0[1-9]|1[0-2])$/).optional(),
  sphere: z.enum(SPHERES).optional(),
});

function loadReferences(): ReferenceEntry[] {
  try {
    const file = path.resolve(process.cwd(), "server", "agents", "reference-registry.json");
    const parsed = JSON.parse(fs.readFileSync(file, "utf8"));
    return Array.isArray(parsed) ? parsed : [];
  } catch {
    return [];
  }
}

export const postAgentAnalysis: RequestHandler = async (req, res, next) => {
  const parsed = agentBody.safeParse(req.body ?? {});
  if (!parsed.success) {
    res.status(400).json({ error: "Filtros da análise inválidos." });
    return;
  }
  const { period, sphere } = parsed.data;
  const params: unknown[] = [];
  const filters: string[] = [];
  if (period) { params.push(period); filters.push(`period = $${params.length}`); }
  if (sphere) { params.push(sphere); filters.push(`sphere = $${params.length}`); }
  const where = filters.length ? `WHERE ${filters.join(" AND ")}` : "";
  try {
    const rows = await getPgPool().query(
      `SELECT period, sphere, organization, person_name AS "personName", role_title AS "roleTitle",
              gross_cents::bigint AS "grossCents", indemnity_cents::bigint AS "indemnityCents", source_url AS "sourceUrl"
         FROM remuneration_records ${where} ORDER BY period DESC, person_name LIMIT 500`,
      params,
    );
    const records: RemunerationInput[] = rows.rows.map((row: any) => ({
      ...row,
      grossCents: Number(row.grossCents),
      indemnityCents: Number(row.indemnityCents),
    }));
    res.json({ ...runSwarm(records, loadReferences()), filters: { period: period ?? null, sphere: sphere ?? null }, limitApplied: records.length === 500 });
  } catch (error) {
    next(error);
  }
};

/* ---------- F05: dossiês em PDF e envio (administrador) ---------- */

const dossierBody = z.object({
  title: z.string().trim().min(3).max(200),
  sections: z.array(z.object({
    heading: z.string().trim().min(1).max(200),
    paragraphs: z.array(z.string().trim().min(1).max(5000)).min(1).max(50),
  })).min(1).max(20),
  sources: z.array(z.string().trim().min(1).max(500)).max(50).default([]),
});

export const postDossier: RequestHandler = async (req, res, next) => {
  const parsed = dossierBody.safeParse(req.body);
  if (!parsed.success) {
    res.status(400).json({ error: "Dados do dossiê inválidos." });
    return;
  }
  const payload: DossierPayload = parsed.data;
  try {
    const rendered = await renderDossierPdf(payload);
    const inserted = await getPgPool().query(
      `INSERT INTO dossier_exports (title, payload_json, payload_sha256, pdf_sha256, pdf_bytes)
       VALUES ($1, $2, $3, $4, $5) RETURNING id, created_at`,
      [payload.title, JSON.stringify(payload), rendered.payloadSha256, rendered.pdfSha256, rendered.pdf],
    );
    res.status(201).json({
      id: Number(inserted.rows[0].id),
      title: payload.title,
      createdAt: inserted.rows[0].created_at,
      payloadSha256: rendered.payloadSha256,
      pdfSha256: rendered.pdfSha256,
    });
  } catch (error) {
    next(error);
  }
};

export const listDossiers: RequestHandler = async (_req, res, next) => {
  try {
    const rows = await getPgPool().query(
      `SELECT id, title, payload_sha256 AS "payloadSha256", pdf_sha256 AS "pdfSha256", created_at AS "createdAt"
         FROM dossier_exports ORDER BY created_at DESC LIMIT 50`,
    );
    res.json({ items: rows.rows.map((row: any) => ({ ...row, id: Number(row.id) })) });
  } catch (error) {
    next(error);
  }
};

const idParam = z.coerce.number().int().positive();

export const getDossierPdf: RequestHandler = async (req, res, next) => {
  const id = idParam.safeParse(req.params.id);
  if (!id.success) { res.status(400).json({ error: "Identificador inválido." }); return; }
  try {
    const rows = await getPgPool().query("SELECT title, pdf_bytes, pdf_sha256 FROM dossier_exports WHERE id = $1", [id.data]);
    if (rows.rows.length === 0) { res.status(404).json({ error: "Dossiê não encontrado." }); return; }
    const row = rows.rows[0];
    res.setHeader("Content-Type", "application/pdf");
    res.setHeader("Content-Disposition", `attachment; filename="dossie-${id.data}.pdf"`);
    res.setHeader("X-Content-SHA256", row.pdf_sha256);
    res.send(row.pdf_bytes);
  } catch (error) {
    next(error);
  }
};

const dispatchBody = z.object({
  channel: z.enum(["email", "whatsapp"]),
  to: z.string().trim().min(3).max(254),
});

export const postDossierDispatch: RequestHandler = async (req, res, next) => {
  const id = idParam.safeParse(req.params.id);
  const parsed = dispatchBody.safeParse(req.body);
  if (!id.success || !parsed.success) {
    res.status(400).json({ error: "Canal ou destinatário inválido." });
    return;
  }
  const { channel, to } = parsed.data;
  if (channel === "email" && !isValidEmail(to)) { res.status(400).json({ error: "E-mail inválido." }); return; }
  if (channel === "whatsapp" && !isValidE164(to)) { res.status(400).json({ error: "Telefone deve estar no formato internacional, ex.: +5511999998888." }); return; }

  try {
    const pool = getPgPool();
    const rows = await pool.query("SELECT title, pdf_bytes, pdf_sha256 FROM dossier_exports WHERE id = $1", [id.data]);
    if (rows.rows.length === 0) { res.status(404).json({ error: "Dossiê não encontrado." }); return; }
    const dossier = rows.rows[0];
    const filename = `dossie-${id.data}.pdf`;
    const caption = `${dossier.title}. SHA-256 do PDF: ${dossier.pdf_sha256}`;
    const result: DispatchResult = channel === "email"
      ? await sendDossierEmail({ to, subject: `Dossiê: ${dossier.title}`, text: caption, pdf: dossier.pdf_bytes, filename })
      : await sendDossierWhatsapp({ to, caption, pdf: dossier.pdf_bytes, filename });

    const masked = channel === "email" ? maskEmail(to) : maskPhone(to);
    await pool.query(
      "INSERT INTO dossier_dispatches (dossier_id, channel, recipient_masked, status, detail) VALUES ($1, $2, $3, $4, $5)",
      [id.data, channel, masked, result.status, result.detail],
    );
    res.status(result.status === "enviado" ? 200 : 202).json({ status: result.status, detail: result.detail, recipient: masked });
  } catch (error) {
    next(error);
  }
};
