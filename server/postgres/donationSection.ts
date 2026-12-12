import { z } from "zod";
import type { PoliticianSection } from "@shared/api";

const donationPayload = z.object({
  electionYear: z.number().int().optional(), totalCents: z.number().int().optional(),
  receiptCount: z.number().int().nonnegative().optional(),
  missingDonorNameCount: z.number().int().nonnegative().optional(),
  sumarioTop10: z.array(z.object({
    donor: z.string(), amount: z.number().finite(),
    donorKind: z.enum(["pessoaFisica", "pessoaJuridica", "naoIdentificado"]).optional(),
  })).max(10),
  byDonorKind: z.array(z.object({
    kind: z.enum(["pessoaFisica", "pessoaJuridica", "naoIdentificado"]),
    totalCents: z.number().int().nonnegative(),
    receiptCount: z.number().int().nonnegative(),
  })).optional(),
});

const DONOR_KIND_LABEL: Record<string, string> = {
  pessoaFisica: "pessoas físicas",
  pessoaJuridica: "pessoas jurídicas (empresas)",
  naoIdentificado: "tipo de doador não identificável pelo documento na fonte",
};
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
      ...(data.byDonorKind?.length
        ? data.byDonorKind.map((bucket) => ({
            label: `Receitas de ${DONOR_KIND_LABEL[bucket.kind]}`,
            value: currency(bucket.totalCents / 100),
            url: sourceUrl,
            origemDados: "TSE — prestação de contas; tipo pelo documento do doador (CPF/CNPJ)",
          }))
        : []),
      ...data.sumarioTop10.map((donation) => ({
        label: donation.donorKind === "pessoaJuridica" ? `${donation.donor} (pessoa jurídica)` : donation.donor,
        value: currency(donation.amount), url: sourceUrl, origemDados: "TSE — prestação de contas",
      })),
    ],
  };
}
