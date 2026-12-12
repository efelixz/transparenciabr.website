/**
 * Item 13 — Cesta básica da cidade. Só entra pesquisa identificada com
 * metodologia publicada (hoje: DIEESE, Pesquisa Nacional da Cesta Básica de
 * Alimentos — 13 produtos, capitais pesquisadas) ou fonte oficial. Cidade
 * sem pesquisa = lacuna; NUNCA se estima pela capital vizinha nem por índice.
 * Comparação com salário mínimo só com o valor oficial do MESMO período
 * (mês/ano), com fonte própria; período diferente = lacuna de comparação.
 * Variação só contra o mês anterior da mesma cidade/fonte/metodologia.
 */
import { fonteValida, parseNumeroBr, type FonteIdentificada, type Lacuna } from "./fonte";

export type ItemCesta = { nome: string; quantidade: number; unidade: string; precoMedio: number | null };
export type RegistroCesta = {
  municipioNome: string; uf: string; municipioIbgeId?: number;
  /** "2026-10" — mês da pesquisa. */
  periodo: string;
  valorTotal: number;
  itens: ItemCesta[];
  fonte: FonteIdentificada;
};
export type SalarioMinimoOficial = { periodo: string; valor: number; fonte: FonteIdentificada };

export function problemasDoRegistro(r: Partial<RegistroCesta>): string[] {
  const p: string[] = [];
  if (!r.municipioNome?.trim() || !/^[A-Z]{2}$/.test(r.uf ?? "")) p.push("município/UF ausentes");
  if (!/^\d{4}-(0[1-9]|1[0-2])$/.test(r.periodo ?? "")) p.push("período deve ser AAAA-MM");
  if (!Number.isFinite(r.valorTotal) || (r.valorTotal as number) <= 0) p.push("valorTotal inválido");
  if (!Array.isArray(r.itens) || !r.itens.length) p.push("itens da cesta ausentes (metodologia exige a composição)");
  else for (const i of r.itens)
    if (!i.nome?.trim() || !(i.quantidade > 0) || !i.unidade?.trim()) p.push(`item inválido: ${i.nome ?? "?"}`);
  if (!fonteValida(r.fonte)) p.push("fonte inválida ou pesquisa sem metodologia identificada");
  return p;
}

export type ResultadoCesta = {
  status: "ok" | "sem-pesquisa";
  registro: RegistroCesta | null;
  variacaoMesAnteriorPercentual: number | null;
  comparacaoSalarioMinimo: { salarioMinimo: number; percentualDoSalario: number; fonte: FonteIdentificada } | null;
  lacunas: Lacuna[];
  nota: string;
};

const NOTA = "Cesta é o custo dos itens da metodologia da pesquisa na cidade pesquisada; não é custo de vida da família nem estimativa para cidades fora da pesquisa.";

export function consultarCesta(
  registros: RegistroCesta[],
  salarios: SalarioMinimoOficial[],
  consulta: { municipioNome: string; uf: string; periodo?: string },
): ResultadoCesta {
  const validos = registros.filter((r) => problemasDoRegistro(r).length === 0);
  const daCidade = validos
    .filter((r) => r.uf === consulta.uf.toUpperCase() &&
      r.municipioNome.toLowerCase() === consulta.municipioNome.toLowerCase() &&
      (!consulta.periodo || r.periodo === consulta.periodo))
    .sort((a, b) => b.periodo.localeCompare(a.periodo));
  if (!daCidade.length) {
    return { status: "sem-pesquisa", registro: null, variacaoMesAnteriorPercentual: null,
      comparacaoSalarioMinimo: null, nota: NOTA,
      lacunas: [{ status: "sem-dado", motivo: `Sem pesquisa de cesta básica identificada para ${consulta.municipioNome}/${consulta.uf.toUpperCase()}${consulta.periodo ? ` em ${consulta.periodo}` : ""}. Não estimamos pela capital nem por índice nacional.` }] };
  }
  const atual = daCidade[0];
  const lacunas: Lacuna[] = [];
  const anterior = validos.find((r) => r.municipioNome === atual.municipioNome && r.uf === atual.uf &&
    r.fonte.nome === atual.fonte.nome && r.periodo < atual.periodo);
  const variacao = anterior
    ? Math.round(((atual.valorTotal - anterior.valorTotal) / anterior.valorTotal) * 10000) / 100 : null;
  if (!anterior) lacunas.push({ status: "sem-dado", motivo: "Sem mês anterior da mesma cidade/fonte importado: variação não calculada." });

  const salario = salarios.find((s) => s.periodo === atual.periodo && s.valor > 0 && fonteValida(s.fonte) && s.fonte.natureza === "oficial");
  const comparacao = salario
    ? { salarioMinimo: salario.valor, fonte: salario.fonte,
        percentualDoSalario: Math.round((atual.valorTotal / salario.valor) * 10000) / 100 } : null;
  if (!comparacao) lacunas.push({ status: "indisponivel", motivo: `Salário mínimo oficial de ${atual.periodo} não importado com fonte: comparação recusada (período diferente não serve).` });
  return { status: "ok", registro: atual, variacaoMesAnteriorPercentual: variacao,
           comparacaoSalarioMinimo: comparacao, lacunas, nota: NOTA };
}

/** Loader CSV (`;`): municipio;uf;periodo;valor_total — itens/fonte vêm do cadastro da pesquisa. */
export function parseCestaCsv(csv: string, itens: ItemCesta[], fonte: FonteIdentificada):
  { registros: RegistroCesta[]; descartadas: number } {
  const linhas = csv.replace(/^﻿/, "").split(/\r?\n/).filter((l) => l.trim());
  const cab = linhas[0]?.split(";").map((c) => c.trim().toLowerCase()) ?? [];
  for (const c of ["municipio", "uf", "periodo", "valor_total"])
    if (!cab.includes(c)) throw new Error(`CSV de cesta sem coluna ${c}; formato mudou = parar, não adivinhar.`);
  const idx = new Map(cab.map((c, i) => [c, i]));
  const registros: RegistroCesta[] = []; let descartadas = 0;
  for (const linha of linhas.slice(1)) {
    const p = linha.split(";");
    const r: RegistroCesta = { municipioNome: p[idx.get("municipio")!]?.trim() ?? "",
      uf: (p[idx.get("uf")!]?.trim() ?? "").toUpperCase(), periodo: p[idx.get("periodo")!]?.trim() ?? "",
      valorTotal: parseNumeroBr(p[idx.get("valor_total")!]) ?? NaN, itens, fonte };
    if (problemasDoRegistro(r).length) descartadas++; else registros.push(r);
  }
  return { registros, descartadas };
}
