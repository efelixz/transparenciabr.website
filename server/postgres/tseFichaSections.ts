import { z } from "zod";
import type { PoliticianSection } from "@shared/api";

/**
 * Seções TSE da ficha a partir do que já está no banco.
 *
 * Lacuna que isto fecha: o adaptador de leitura expunha só a doação mais
 * recente (LIMIT 1) e só o total de bens por ano, mesmo com vários anos
 * importados em politician_field_values / politician_assets. Aqui montamos
 * a seção com todos os anos presentes, sem inventar ano ausente: ano sem
 * importação simplesmente não aparece, e o resumo diz isso.
 */
const currency = (cents: number) =>
  (cents / 100).toLocaleString("pt-BR", { style: "currency", currency: "BRL" });

const donationPayload = z.object({
  electionYear: z.number().int(),
  totalCents: z.number().int().optional(),
  receiptCount: z.number().int().nonnegative().optional(),
  donorCount: z.number().int().nonnegative().optional(),
  missingDonorNameCount: z.number().int().nonnegative().optional(),
  collectedAt: z.string().optional(),
  byNature: z
    .array(z.object({ nature: z.string(), totalCents: z.number().int(), receiptCount: z.number().int().nonnegative() }))
    .optional(),
  sumarioTop10: z.array(z.object({ donor: z.string(), amount: z.number().finite() })).max(10),
});

export type DonationRow = { field_value_json: unknown; source_url: string | null };

export function buildMultiYearDonationSection(rows: DonationRow[]): PoliticianSection | null {
  const parsed = rows
    .flatMap((row) => {
      const result = donationPayload.safeParse(row.field_value_json);
      return result.success && result.data.sumarioTop10.length
        ? [{ data: result.data, sourceUrl: row.source_url }]
        : [];
    })
    // Um registro por eleição: se houver duplicata do mesmo ano, fica a coleta mais recente.
    .sort((a, b) => (b.data.collectedAt ?? "").localeCompare(a.data.collectedAt ?? ""))
    .filter((entry, index, all) => all.findIndex((other) => other.data.electionYear === entry.data.electionYear) === index)
    .sort((a, b) => b.data.electionYear - a.data.electionYear);
  if (!parsed.length) return null;
  const years = parsed.map((entry) => entry.data.electionYear);
  const partial = parsed.some((entry) => entry.data.missingDonorNameCount);
  const itens: PoliticianSection["itens"] = [];
  for (const { data, sourceUrl } of parsed) {
    if (data.totalCents !== undefined) {
      itens.push({
        label: `Total de receitas declaradas em ${data.electionYear}`,
        value: currency(data.totalCents),
        descricao: [
          data.receiptCount !== undefined ? `${data.receiptCount.toLocaleString("pt-BR")} itens de receita` : null,
          data.donorCount !== undefined ? `${data.donorCount.toLocaleString("pt-BR")} fontes/doadores` : null,
          "inclui recursos financeiros e estimáveis; lista abaixo mostra só as maiores fontes",
        ]
          .filter(Boolean)
          .join(" · "),
        url: sourceUrl,
        origemDados: `TSE — prestação de contas ${data.electionYear}`,
      });
    }
    for (const nature of data.byNature ?? []) {
      itens.push({
        label: `${nature.nature} (${data.electionYear})`,
        value: currency(nature.totalCents),
        descricao: `${nature.receiptCount.toLocaleString("pt-BR")} itens nesta natureza de receita`,
        url: sourceUrl,
        origemDados: `TSE — prestação de contas ${data.electionYear}`,
      });
    }
    for (const donation of data.sumarioTop10) {
      itens.push({
        label: `${donation.donor} (${data.electionYear})`,
        value: donation.amount.toLocaleString("pt-BR", { style: "currency", currency: "BRL" }),
        url: sourceUrl,
        origemDados: `TSE — prestação de contas ${data.electionYear}`,
      });
    }
  }
  return {
    status: partial ? "partial" : "available",
    resumo:
      `Receitas de campanha declaradas ao TSE nas eleições importadas (${years.join(", ")}). ` +
      "Eleição sem importação não aparece aqui e não significa receita zero." +
      (partial ? " Há itens sem identificação nominal do doador na fonte." : ""),
    itens,
  };
}

const assetDetailPayload = z.object({
  electionYear: z.number().int(),
  totalCents: z.number().int(),
  itemCount: z.number().int().nonnegative(),
  missingTypeCount: z.number().int().nonnegative().optional(),
  byType: z
    .array(z.object({ type: z.string(), itemCount: z.number().int().nonnegative(), totalCents: z.number().int() }))
    .optional(),
  topItems: z
    .array(
      z.object({
        type: z.string().nullable(),
        description: z.string().nullable(),
        amountCents: z.number().int(),
      }),
    )
    .max(10)
    .optional(),
  collectedAt: z.string().optional(),
});

export type AssetRow = { asset_year: number; declared_total: number | string; source_url: string | null };
export type AssetDetailRow = { field_value_json: unknown; source_url: string | null };

export function buildAssetSection(
  totals: AssetRow[],
  details: AssetDetailRow[],
): PoliticianSection | null {
  const detailByYear = new Map<number, { data: z.infer<typeof assetDetailPayload>; sourceUrl: string | null }>();
  for (const row of details) {
    const parsed = assetDetailPayload.safeParse(row.field_value_json);
    if (!parsed.success) continue;
    const current = detailByYear.get(parsed.data.electionYear);
    if (!current || (parsed.data.collectedAt ?? "") > (current.data.collectedAt ?? "")) {
      detailByYear.set(parsed.data.electionYear, { data: parsed.data, sourceUrl: row.source_url });
    }
  }
  const years = [...new Set([...totals.map((row) => row.asset_year), ...detailByYear.keys()])].sort(
    (a, b) => b - a,
  );
  if (!years.length) return null;
  const itens: PoliticianSection["itens"] = [];
  let partial = false;
  for (const year of years) {
    const total = totals.find((row) => row.asset_year === year);
    const detail = detailByYear.get(year);
    const totalCents = detail?.data.totalCents ?? Math.round(Number(total?.declared_total) * 100);
    if (!Number.isFinite(totalCents)) continue;
    itens.push({
      label: `Bens declarados em ${year}`,
      value: currency(totalCents),
      descricao: detail
        ? `${detail.data.itemCount.toLocaleString("pt-BR")} itens declarados nesta eleição`
        : "Total importado sem detalhamento por item nesta base",
      url: detail?.sourceUrl ?? total?.source_url ?? null,
      origemDados: `TSE · eleição ${year}`,
    });
    if (!detail) partial = true;
    for (const bucket of detail?.data.byType ?? []) {
      itens.push({
        label: `${bucket.type} (${year})`,
        value: currency(bucket.totalCents),
        descricao: `${bucket.itemCount.toLocaleString("pt-BR")} itens deste tipo`,
        url: detail?.sourceUrl ?? null,
        origemDados: `TSE · eleição ${year}`,
      });
    }
    for (const item of detail?.data.topItems ?? []) {
      itens.push({
        label: `${item.type ?? "Bem sem tipo informado"} (${year})`,
        value: currency(item.amountCents),
        descricao: item.description
          ? `Descrição declarada ao TSE: ${item.description}`
          : "Sem descrição declarada na fonte",
        url: detail?.sourceUrl ?? null,
        origemDados: `TSE · eleição ${year}`,
      });
    }
    if (detail?.data.missingTypeCount) partial = true;
  }
  if (!itens.length) return null;
  return {
    status: partial ? "partial" : "available",
    resumo:
      `Bens declarados em candidaturas ao TSE nas eleições importadas (${years.join(", ")}), ` +
      "com tipo e maiores itens quando o detalhamento foi importado. Valor declarado pelo candidato; " +
      "não é patrimônio atual nem avaliação de origem dos recursos. Eleição sem importação não aparece e não significa bem zero.",
    itens,
  };
}
