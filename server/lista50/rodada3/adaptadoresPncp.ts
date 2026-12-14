/**
 * Itens 23–26 — adaptadores/parsers PNCP da ligação.
 *
 * Fonte real já importada: tabela public_contracts (server/postgres/pncp.ts
 * + importPncpData.ts). O que ela NÃO tem — e por isso vira lacuna, nunca
 * inferência:
 * - aditivos documentados: initial_value × global_value mostra que o valor
 *   mudou, mas não documenta termo aditivo; aditivos = null (desconhecidos);
 * - pagamento/entrega: contratado ≠ pago; rastro só documenta a etapa
 *   empenho/contrato a partir do contrato;
 * - itens de compra: sem tabela de itens; parser do payload PNCP pronto e
 *   testado, loader pós-deploy (ver docs/LISTA50_RODADA3.md).
 */
import type { AditivoOficial, ContratoOficial } from "../../lista4/rodada1/contrato";
import type { RegistroContratoCidade } from "../../lista4/rodada1/rankingCidade";
import type { ItemCompraOficial } from "../../lista4/rodada1/precoReferencia";
import type { RegistroEtapa } from "../../lista4/rodada1/rastro";
import type { FonteOficial } from "./tipos";

/** Linha de public_contracts como sai do Postgres (NUMERIC/DATE como texto). */
export interface LinhaContratoPncp {
  pncp_id: string;
  organization_name: string;
  supplier_name: string;
  supplier_cnpj: string | null;
  supplier_type: string;
  contract_object: string;
  initial_value: string | number | null;
  global_value: string | number | null;
  state: string | null;
  city: string | null;
  publication_date: string;
  signing_date: string | null;
  start_date: string | null;
  end_date: string | null;
  source_url: string;
  collected_at: string | Date;
}

const numero = (v: string | number | null | undefined): number | null => {
  if (v === null || v === undefined) return null;
  const n = typeof v === "number" ? v : Number(v);
  return Number.isFinite(n) && n >= 0 ? n : null;
};

const dataIso = (v: string | Date | null | undefined): string | null => {
  if (!v) return null;
  const s = v instanceof Date ? v.toISOString() : String(v);
  const d = s.slice(0, 10);
  return /^\d{4}-\d{2}-\d{2}$/.test(d) ? d : null;
};

export const fontePncp = (linha: LinhaContratoPncp): FonteOficial => ({
  nome: "Portal Nacional de Contratações Públicas — PNCP",
  url: linha.source_url,
  coletadoEm: dataIso(linha.collected_at) ?? dataIso(linha.publication_date) ?? "1970-01-01",
});

/**
 * Item 23 — linhas PNCP → registros do ranking da cidade.
 * Ano do ranking = ano de ASSINATURA; contrato sem data de assinatura fica
 * fora e é contado (não entra pelo ano de publicação fingindo assinatura).
 * Valor = valor global atual publicado: é CONTRATADO, não pago nem entregue.
 * Fornecedor pessoa física (supplier_type ≠ PJ): documento nunca entra;
 * agrupamento cai para o nome (chaveEmpresa da lista4).
 */
export function adaptarContratosCidade(linhas: LinhaContratoPncp[]): {
  registros: RegistroContratoCidade[];
  semDataAssinatura: number;
} {
  const registros: RegistroContratoCidade[] = [];
  let semDataAssinatura = 0;
  for (const l of linhas) {
    const assinatura = dataIso(l.signing_date);
    if (!assinatura) { semDataAssinatura++; continue; }
    if (!l.city?.trim() || !l.state?.trim()) continue;
    registros.push({
      idPncp: l.pncp_id,
      municipioNome: l.city,
      uf: l.state.toUpperCase(),
      anoAssinatura: Number(assinatura.slice(0, 4)),
      empresaNome: l.supplier_name,
      empresaDocumento: l.supplier_type === "PJ" ? l.supplier_cnpj : null,
      valor: numero(l.global_value),
      fonte: fontePncp(l),
    });
  }
  return { registros, semDataAssinatura };
}

/**
 * Itens 24/25 — linha PNCP → ContratoOficial. aditivos = null: a base atual
 * não importa termos aditivos, então "desconhecidos" (lacuna), nunca [].
 */
export function adaptarContratoCompleto(l: LinhaContratoPncp): ContratoOficial {
  return {
    idPncp: l.pncp_id,
    numeroContrato: null,
    orgaoNome: l.organization_name,
    municipioNome: l.city,
    uf: l.state ? l.state.toUpperCase() : null,
    empresaNome: l.supplier_name,
    empresaDocumento: l.supplier_type === "PJ" ? l.supplier_cnpj : null,
    objeto: l.contract_object,
    valorOriginal: numero(l.initial_value),
    valorAtual: numero(l.global_value),
    dataAssinatura: dataIso(l.signing_date),
    vigenciaInicio: dataIso(l.start_date),
    vigenciaFim: dataIso(l.end_date),
    aditivos: null,
    fonte: fontePncp(l),
  };
}

/**
 * Item 24 — o contrato documenta SOMENTE a etapa empenho/contrato do
 * rastro. Origem, pagamento e entrega continuam lacunas nomeadas no
 * montarRastro; nada é somado entre etapas.
 */
export function etapaDoContrato(c: ContratoOficial): RegistroEtapa {
  return {
    tipo: "empenho-contrato",
    descricao:
      `Contrato ${c.idPncp ?? c.numeroContrato ?? "(sem identificador)"} — ${c.orgaoNome} × ${c.empresaNome}` +
      (c.objeto ? `: ${c.objeto}` : "") +
      ". Valor é o contratado publicado no PNCP; não prova pagamento nem entrega.",
    valor: c.valorAtual ?? c.valorOriginal,
    data: c.dataAssinatura ?? null,
    documentoId: c.idPncp ?? c.numeroContrato ?? null,
    fonte: c.fonte,
  };
}

/**
 * Item 25 — parser defensivo do payload de termos/aditivos do PNCP
 * (loader pós-deploy: confirmar o formato contra a API real antes de
 * ligar; campo ausente vira null = lacuna, nunca zero nem chute).
 * Aceita array cru ou { data: [...] }.
 */
export function parseAditivosPncp(payload: unknown, fonte: FonteOficial): AditivoOficial[] {
  const lista = Array.isArray(payload)
    ? payload
    : Array.isArray((payload as { data?: unknown })?.data)
      ? ((payload as { data: unknown[] }).data)
      : [];
  return lista
    .filter((x): x is Record<string, unknown> => typeof x === "object" && x !== null)
    .map((x) => ({
      numero: typeof x.numeroTermoAditivo === "string" ? x.numeroTermoAditivo
        : typeof x.numero === "string" ? x.numero : null,
      data: dataIso(typeof x.dataAssinatura === "string" ? x.dataAssinatura
        : typeof x.data === "string" ? x.data : null),
      valorAcrescimo: numero(
        typeof x.valorAcrescimo === "number" || typeof x.valorAcrescimo === "string"
          ? (x.valorAcrescimo as string | number) : null),
      valorSupressao: numero(
        typeof x.valorSupressao === "number" || typeof x.valorSupressao === "string"
          ? (x.valorSupressao as string | number) : null),
      novaVigenciaFim: dataIso(typeof x.dataVigenciaFim === "string" ? x.dataVigenciaFim : null),
      objeto: typeof x.objetoTermo === "string" ? x.objetoTermo
        : typeof x.objeto === "string" ? x.objeto : null,
      fonte,
    }));
}

/**
 * Item 26 — parser defensivo de itens de compra do PNCP (loader pós-deploy).
 * Preço unitário: prefere o homologado quando presente, senão o estimado —
 * e o campo usado vai no objeto? Não: sem distinguir, a mediana misturaria
 * estimativa com preço final. Por isso só entra item com preço homologado
 * explícito (valorUnitarioHomologado); estimado sozinho fica fora e é
 * contado em `semPrecoHomologado`.
 */
export function parseItensCompraPncp(
  payload: unknown,
  fonte: FonteOficial,
): { itens: ItemCompraOficial[]; semPrecoHomologado: number; descartados: number } {
  const lista = Array.isArray(payload)
    ? payload
    : Array.isArray((payload as { data?: unknown })?.data)
      ? ((payload as { data: unknown[] }).data)
      : [];
  const itens: ItemCompraOficial[] = [];
  let semPrecoHomologado = 0;
  let descartados = 0;
  for (const bruto of lista) {
    if (typeof bruto !== "object" || bruto === null) { descartados++; continue; }
    const x = bruto as Record<string, unknown>;
    const descricao = typeof x.descricao === "string" ? x.descricao
      : typeof x.materialServicoNome === "string" ? x.materialServicoNome : "";
    const unidade = typeof x.unidadeMedida === "string" ? x.unidadeMedida : "";
    const data = dataIso(typeof x.dataCompra === "string" ? x.dataCompra
      : typeof x.dataResultado === "string" ? x.dataResultado : null);
    if (!descricao.trim() || !unidade.trim() || !data) { descartados++; continue; }
    const preco = numero(
      typeof x.valorUnitarioHomologado === "number" || typeof x.valorUnitarioHomologado === "string"
        ? (x.valorUnitarioHomologado as string | number) : null);
    if (preco === null) { semPrecoHomologado++; continue; }
    itens.push({
      descricaoItem: descricao,
      codigoCatalogo: typeof x.codigoCatalogo === "string" ? x.codigoCatalogo
        : typeof x.materialServicoCodigo === "string" ? x.materialServicoCodigo : null,
      unidade,
      quantidade: numero(typeof x.quantidade === "number" ? x.quantidade : null),
      precoUnitario: preco,
      dataCompra: data,
      orgaoNome: typeof x.orgaoNome === "string" ? x.orgaoNome : null,
      municipioNome: typeof x.municipioNome === "string" ? x.municipioNome : null,
      uf: typeof x.uf === "string" ? x.uf.toUpperCase() : null,
      fonte,
    });
  }
  return { itens, semPrecoHomologado, descartados };
}
