import { RequestHandler } from "express";
import type {
  PublicSpendingCategory,
  PublicSpendingGap,
  PublicSpendingProfile,
  PublicSpendingRecord,
} from "@shared/public-spending";
import { getPgPool } from "../postgres/client";
import {
  defaultGapsForRole,
  PUBLIC_SPENDING_METHODOLOGY_NOTE,
  validateRecords,
} from "../postgres/publicSpending";
import { buildPressLayer, type PoliticianNewsRow } from "../press/pressLayer";
import { safeErrorMessage } from "../security/errors";

/**
 * GET /api/politicos/:slug/gastos-publicos
 *
 * Monta o PublicSpendingProfile em duas camadas que nunca se misturam:
 * oficial (politician_public_spending + lacunas) e imprensa (politician_news
 * mapeada para PressLayerItem). Sem importação, devolve lacunas padrão
 * honestas por cargo — nunca valor zero inventado.
 *
 * A camada de imprensa usa server/press/pressLayer.ts (buildPressLayer):
 * classifica, extrai valor alegado e deduplica republicações. Nunca soma
 * com a camada oficial.
 */

interface SpendingRow {
  category: PublicSpendingCategory;
  is_structure: boolean;
  amount_cents: string;
  period: string;
  payer_organization: string;
  description: string;
  source_name: string;
  source_url: string;
  limitation: string | null;
  record_count: number;
  collected_at: Date | string;
}

interface GapRow {
  category: PublicSpendingCategory;
  reason: PublicSpendingGap["reason"];
  description: string;
  source_name: string | null;
  source_url: string | null;
  sealed_amount_cents: string | null;
  sealed_record_count: number | null;
  period: string | null;
}

const isMissingTable = (error: unknown) =>
  typeof error === "object" && error !== null && (error as { code?: string }).code === "42P01";

export const getPoliticianPublicSpending: RequestHandler = async (req, res) => {
  const slug = String(req.params.slug ?? "");
  try {
    const pool = getPgPool();
    const politician = await pool.query<{
      id: string;
      display_name: string | null;
      full_name: string | null;
      office_title: string | null;
    }>("SELECT id, display_name, full_name, office_title FROM politicians WHERE slug = $1", [slug]);
    if (politician.rows.length === 0) {
      res.status(404).json({ error: "Político não encontrado." });
      return;
    }
    const person = politician.rows[0];

    let records: PublicSpendingRecord[] = [];
    let storedGaps: PublicSpendingGap[] = [];
    try {
      const [spending, gaps] = await Promise.all([
        pool.query<SpendingRow>(
          `SELECT category, is_structure, amount_cents, period, payer_organization, description,
                  source_name, source_url, limitation, record_count, collected_at
             FROM politician_public_spending
            WHERE politician_id = $1
            ORDER BY category, period DESC`,
          [person.id],
        ),
        pool.query<GapRow>(
          `SELECT category, reason, description, source_name, source_url,
                  sealed_amount_cents, sealed_record_count, period
             FROM politician_public_spending_gaps
            WHERE politician_id = $1
            ORDER BY category, period DESC NULLS LAST`,
          [person.id],
        ),
      ]);
      // Defesa em profundidade: registro sem fonte oficial https não sai da API.
      records = validateRecords(
        spending.rows.map((row) => ({
          category: row.category,
          isStructure: row.is_structure,
          amountCents: Number(row.amount_cents),
          period: row.period,
          payerOrganization: row.payer_organization,
          description: row.description,
          sourceName: row.source_name,
          sourceUrl: row.source_url,
          collectedAt:
            row.collected_at instanceof Date ? row.collected_at.toISOString() : String(row.collected_at),
          limitation: row.limitation,
          recordCount: row.record_count,
        })),
      );
      storedGaps = gaps.rows.map((row) => ({
        category: row.category,
        reason: row.reason,
        description: row.description,
        sourceName: row.source_name,
        sourceUrl: row.source_url,
        sealedAmountCents: row.sealed_amount_cents == null ? null : Number(row.sealed_amount_cents),
        sealedRecordCount: row.sealed_record_count,
        period: row.period,
      }));
    } catch (error) {
      // Tabela ainda não migrada neste ambiente: perfil só com lacunas padrão.
      if (!isMissingTable(error)) throw error;
    }

    const covered = new Set<PublicSpendingCategory>([
      ...records.map((r) => r.category),
      ...storedGaps.map((g) => g.category),
    ]);
    const gaps = [...storedGaps, ...defaultGapsForRole(person.office_title, covered)];

    let pressLayer: { press: PublicSpendingProfile["press"]; pressIndependentOrigins: number } = {
      press: [],
      pressIndependentOrigins: 0,
    };
    try {
      const news = await pool.query<PoliticianNewsRow>(
        `SELECT title, url, publisher, published_at
           FROM politician_news
          WHERE politician_id = $1
          ORDER BY published_at DESC NULLS LAST
          LIMIT 50`,
        [person.id],
      );
      pressLayer = buildPressLayer(news.rows);
    } catch (error) {
      if (!isMissingTable(error)) throw error;
    }

    const profile: PublicSpendingProfile = {
      slug,
      personName: person.display_name ?? person.full_name ?? slug,
      roleNote: person.office_title,
      records,
      gaps,
      press: pressLayer.press,
      pressIndependentOrigins: pressLayer.pressIndependentOrigins,
      collectedAt: records.length
        ? records.map((r) => r.collectedAt).sort().slice(-1)[0] ?? null
        : null,
      methodologyNote: PUBLIC_SPENDING_METHODOLOGY_NOTE,
    };
    res.json(profile);
  } catch (error) {
    console.error("[gastos-publicos] erro:", safeErrorMessage(error, "erro desconhecido"));
    res.status(500).json({ error: "Não foi possível carregar os gastos públicos agora." });
  }
};
