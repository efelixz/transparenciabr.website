import { z } from "zod";
import type { PoliticianSection } from "@shared/api";

const donationPayload = z.object({
  electionYear: z.number().int().optional(), totalCents: z.number().int().optional(),
  receiptCount: z.number().int().nonnegative().optional(),
  missingDonorNameCount: z.number().int().nonnegative().optional(),
  sumarioTop10: z.array(z.object({ donor: z.string(), amount: z.number().finite() })).max(10),
});
const currency = (value: number) => value.toLocaleString("pt-BR", { style: "currency", currency: "BRL" });

export function buildDonationSection(payload: unknown, sourceUrl: string | null): PoliticianSection | null {
  const parsed = donationPayload.safeParse(payload);
  if (!parsed.success || !parsed.data.sumarioTop10.length) return null;
  const data = parsed.data;
  const year = data.electionYear ? ` de ${data.electionYear}` : "";
  return {
    status: data.missingDonorNameCount ? "partial" : "available",
    resumo: `Receitas declaradas na campanha${year}, incluindo recursos financeiros e estimáveis. ${data.receiptCount !== undefined ? `${data.receiptCount.toLocaleString("pt-BR")} itens de receita. ` : ""}A lista mostra até dez maiores fontes, não a relação completa de receitas.${data.missingDonorNameCount ? " Há itens sem identificação nominal do doador na fonte." : ""}`,
    itens: [
      ...(data.totalCents !== undefined ? [{ label: `Total declarado${year}`, value: currency(data.totalCents / 100), url: sourceUrl, origemDados: "TSE — prestação de contas" }] : []),
      ...data.sumarioTop10.map((donation) => ({ label: donation.donor, value: currency(donation.amount), url: sourceUrl, origemDados: "TSE — prestação de contas" })),
    ],
  };
}
