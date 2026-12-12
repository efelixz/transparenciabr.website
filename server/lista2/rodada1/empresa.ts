import { normalizeCnpj } from "../../postgres/publicIdentifiers";
import { fonteOficialUrl, type Envelope } from "./tipos";

/**
 * Item 5 — Perfil da empresa contratada.
 * Contratos modelados (PNCP/public_contracts), sanções oficiais (CEIS/CNEP da
 * CGU) e sócios SOMENTE com fonte oficial, tudo via loaders injetáveis.
 *
 * Regra de CNPJ existente no repo (seguida aqui): contrato de pessoa jurídica
 * exibe o CNPJ integral normalizado (server/postgres/companyContracts.ts:
 * `CNPJ: ${supplier_cnpj}`; pncp.ts grava supplierCnpj só para PJ e null para
 * PF — CPF de pessoa física nunca é exibido). Aqui formatamos o integral
 * como XX.XXX.XXX/XXXX-XX e recusamos documento que não seja CNPJ válido
 * (normalizeCnpj, com dígitos verificadores).
 */
export function formatarCnpj(cnpj: string): string {
  const n = normalizeCnpj(cnpj); // lança se inválido
  return `${n.slice(0, 2)}.${n.slice(2, 5)}.${n.slice(5, 8)}/${n.slice(8, 12)}-${n.slice(12)}`;
}

export interface ContratoEmpresa {
  orgao: string;
  objeto: string | null;
  valorGlobalCents: number | null; // null = não informado, nunca zero
  dataPublicacao: string | null;
  fonteUrl: string;
}

export interface SancaoOficial {
  tipo: string; // ex.: CEIS — inidoneidade; CNEP — multa
  orgaoSancionador: string;
  periodo: string | null;
  fonteUrl: string;
}

export interface SocioOficial {
  nome: string;
  qualificacao: string | null;
  fonteUrl: string; // ex.: Receita Federal/QSA publicado oficialmente
  [extra: string]: unknown; // documento do sócio nunca sai
}

export interface EmpresaDados {
  cnpj: string;
  cnpjFormatado: string;
  razaoSocial: string | null;
  totalRecebidoCents: number | null;
  contratosSemValor: number;
  porOrgao: Array<{ orgao: string; contratos: number; totalCents: number; semValor: number }>;
  contratos: ContratoEmpresa[];
  sancoes: SancaoOficial[];
  socios: Array<{ nome: string; qualificacao: string | null; fonteUrl: string }>;
}

export interface EmpresaLoaders {
  carregarContratos?: (cnpj: string) => Promise<{ razaoSocial: string | null; contratos: ContratoEmpresa[]; cobertura?: string | null }>;
  carregarSancoes?: (cnpj: string) => Promise<SancaoOficial[]>;
  carregarSocios?: (cnpj: string) => Promise<SocioOficial[]>;
}

export async function montarPerfilEmpresa(
  cnpjBruto: string,
  loaders: EmpresaLoaders = {},
): Promise<Envelope<EmpresaDados>> {
  const cnpj = normalizeCnpj(cnpjBruto); // RangeError/Error se inválido — rota traduz p/ 400
  const lacunas: string[] = [];

  let razaoSocial: string | null = null;
  let contratos: ContratoEmpresa[] = [];
  if (!loaders.carregarContratos) {
    lacunas.push("Loader de contratos não ligado (public_contracts/PNCP por supplier_cnpj).");
  } else {
    const r = await loaders.carregarContratos(cnpj);
    razaoSocial = r.razaoSocial;
    contratos = r.contratos.filter((c) => fonteOficialUrl(c.fonteUrl) !== null);
    if (contratos.length < r.contratos.length)
      lacunas.push(`${r.contratos.length - contratos.length} contrato(s) descartados sem fonte oficial.`);
    if (r.cobertura) lacunas.push(`Cobertura dos contratos: ${r.cobertura}`);
    if (!contratos.length) lacunas.push("Nenhum contrato importado para este CNPJ; total desconhecido, não R$ 0.");
  }

  const porOrgaoMap = new Map<string, EmpresaDados["porOrgao"][number]>();
  let total = 0;
  let algumValor = false;
  let semValor = 0;
  for (const c of contratos) {
    const item = porOrgaoMap.get(c.orgao) ?? { orgao: c.orgao, contratos: 0, totalCents: 0, semValor: 0 };
    item.contratos++;
    if (c.valorGlobalCents === null) { item.semValor++; semValor++; }
    else { item.totalCents += c.valorGlobalCents; total += c.valorGlobalCents; algumValor = true; }
    porOrgaoMap.set(c.orgao, item);
  }
  if (semValor) lacunas.push(`${semValor} contrato(s) sem valor global informado; fora do total (não contam como zero).`);

  let sancoes: SancaoOficial[] = [];
  if (!loaders.carregarSancoes) lacunas.push("Sanções (CEIS/CNEP-CGU) não consultadas: loader não ligado. Ausência aqui NÃO significa empresa sem sanção.");
  else {
    const brutas = await loaders.carregarSancoes(cnpj);
    sancoes = brutas.filter((s) => fonteOficialUrl(s.fonteUrl) !== null);
    if (sancoes.length < brutas.length) lacunas.push("Sanção(ões) sem fonte oficial descartadas.");
  }

  let socios: EmpresaDados["socios"] = [];
  if (!loaders.carregarSocios) lacunas.push("Quadro societário não consultado: exige fonte oficial (Receita Federal/QSA); nenhum sócio é inferido.");
  else {
    const brutos = await loaders.carregarSocios(cnpj);
    socios = brutos
      .filter((s) => fonteOficialUrl(s.fonteUrl) !== null && s.nome)
      .map((s) => ({ nome: s.nome, qualificacao: s.qualificacao, fonteUrl: fonteOficialUrl(s.fonteUrl)! }));
    if (socios.length < brutos.length) lacunas.push("Sócio(s) sem fonte oficial descartados.");
  }

  return {
    status: contratos.length && !lacunas.length ? "ok" : contratos.length ? "parcial" : "lacuna",
    fonte: "PNCP (contratos) · CGU CEIS/CNEP (sanções) · Receita Federal (sócios), por registro",
    fonteUrl: contratos[0]?.fonteUrl ?? null,
    periodo: null,
    limitacoes: [
      "Total é soma do valor global dos contratos importados, não o valor efetivamente pago; contrato não indica irregularidade.",
      "CNPJ exibido integral por ser pessoa jurídica contratada (regra existente do repo); documento de pessoa física nunca é exibido.",
    ],
    lacunas,
    dados: {
      cnpj, cnpjFormatado: formatarCnpj(cnpj), razaoSocial,
      totalRecebidoCents: algumValor ? total : null,
      contratosSemValor: semValor,
      porOrgao: [...porOrgaoMap.values()].sort((a, b) => b.totalCents - a.totalCents),
      contratos, sancoes, socios,
    },
  };
}
