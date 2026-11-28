import { z } from "zod";
import { normalizeCnpj } from "./publicIdentifiers";

const contractSchema = z.object({
  numeroControlePNCP: z.string().min(1), anoContrato: z.number().int().positive(), sequencialContrato: z.number().int().positive(),
  objetoContrato: z.string().min(1), nomeRazaoSocialFornecedor: z.string(), tipoPessoa: z.string(), niFornecedor: z.string().nullable(),
  valorInicial: z.number().finite().nonnegative().nullable(), valorGlobal: z.number().finite().nonnegative().nullable(),
  dataPublicacaoPncp: z.string(), dataAtualizacaoGlobal: z.string().optional(), dataAtualizacao: z.string().optional(),
  dataAssinatura: z.string().nullable(), dataVigenciaInicio: z.string().nullable(), dataVigenciaFim: z.string().nullable(),
  orgaoEntidade: z.object({ cnpj: z.string(), razaoSocial: z.string() }),
  unidadeOrgao: z.object({ ufSigla: z.string(), municipioNome: z.string() }).nullable(),
});
export const pncpPageSchema = z.object({
  data: z.array(z.unknown()), totalRegistros: z.number().int().nonnegative(), totalPaginas: z.number().int().nonnegative(), numeroPagina: z.number().int().positive(),
});

export function normalizePncpContract(value: unknown) {
  const record = contractSchema.parse(value);
  const orgCnpj = normalizeCnpj(record.orgaoEntidade.cnpj);
  const expected = `${orgCnpj}-2-${String(record.sequencialContrato).padStart(6, "0")}/${record.anoContrato}`;
  if (record.numeroControlePNCP !== expected) throw new Error("Identificador PNCP diverge do órgão, ano ou sequencial");
  const date = (value: string | null | undefined) => {
    if (!value) return null;
    const raw = value.slice(0, 10);
    if (!/^\d{4}-\d{2}-\d{2}$/.test(raw) || new Date(`${raw}T00:00:00Z`).toISOString().slice(0, 10) !== raw) throw new Error("Data PNCP inválida");
    return raw;
  };
  const money = (value: number | null) => {
    if (value === null) return null;
    if (value >= 1e14) throw new Error("Valor PNCP acima do limite suportado");
    return value.toFixed(2);
  };
  return {
    id: record.numeroControlePNCP, orgCnpj, organization: record.orgaoEntidade.razaoSocial,
    supplierCnpj: record.tipoPessoa === "PJ" && record.niFornecedor ? normalizeCnpj(record.niFornecedor) : null,
    supplierName: record.nomeRazaoSocialFornecedor, supplierType: record.tipoPessoa,
    object: record.objetoContrato, initialValue: money(record.valorInicial), globalValue: money(record.valorGlobal),
    state: record.unidadeOrgao?.ufSigla || null, city: record.unidadeOrgao?.municipioNome || null,
    publicationDate: date(record.dataPublicacaoPncp)!, signingDate: date(record.dataAssinatura),
    startDate: date(record.dataVigenciaInicio), endDate: date(record.dataVigenciaFim),
    sourceUpdatedAt: record.dataAtualizacaoGlobal || record.dataAtualizacao || record.dataPublicacaoPncp,
    sourceUrl: `https://pncp.gov.br/app/contratos/${orgCnpj}/${record.anoContrato}/${record.sequencialContrato}`,
  };
}
