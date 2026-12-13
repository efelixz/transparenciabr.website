/**
 * Item 8 — Aluguel/imóvel por bairro: só índice/pesquisa identificada.
 *
 * Entra apenas registro de pesquisa identificada com metodologia publicada
 * (lista fechada em fonte.ts: Fipe, FGV, DIEESE) ou fonte oficial, com
 * período, escopo (bairro OU cidade), amostra quando a fonte declara e a
 * limitação da própria fonte. Bairro/cidade sem registro = lacuna explícita:
 * NUNCA se estima pela cidade vizinha, por outro bairro nem pelo índice da
 * cidade apresentado como se fosse do bairro (o índice da cidade, quando
 * existe, vai em campo separado e rotulado como contexto da cidade).
 */
import { fonteValida, normalizarNome, parseNumeroBr, type FonteIdentificada, type Lacuna } from "./fonte";

export type RegistroIndiceImovel = {
  municipioNome: string;
  uf: string;
  /** null = índice da cidade inteira (nunca apresentar como do bairro). */
  bairro: string | null;
  /** "2026-11" — mês de referência do índice. */
  periodo: string;
  tipo: "aluguel" | "venda";
  /** R$/m² do índice (mediana/média conforme metodologia da fonte). */
  valorM2: number;
  variacao12MesesPercentual: number | null;
  /** Nº de anúncios/observações, se a fonte declara; null = não declarado. */
  amostra: number | null;
  fonte: FonteIdentificada;
  /** Limitação declarada da pesquisa (ex.: anúncios, não contratos fechados). */
  limitacao: string;
};

export function problemasDoRegistroImovel(r: Partial<RegistroIndiceImovel>): string[] {
  const p: string[] = [];
  if (!r.municipioNome?.trim() || !/^[A-Z]{2}$/.test(r.uf ?? "")) p.push("município/UF ausentes");
  if (r.bairro !== null && r.bairro !== undefined && !r.bairro.trim()) p.push("bairro vazio (use null p/ cidade)");
  if (!/^\d{4}-(0[1-9]|1[0-2])$/.test(r.periodo ?? "")) p.push("período deve ser AAAA-MM");
  if (r.tipo !== "aluguel" && r.tipo !== "venda") p.push("tipo deve ser aluguel|venda");
  if (!Number.isFinite(r.valorM2) || (r.valorM2 as number) <= 0) p.push("valorM2 inválido");
  if (r.variacao12MesesPercentual !== null && r.variacao12MesesPercentual !== undefined &&
      !Number.isFinite(r.variacao12MesesPercentual)) p.push("variacao12MesesPercentual inválida");
  if (r.amostra !== null && r.amostra !== undefined &&
      (!Number.isInteger(r.amostra) || (r.amostra as number) <= 0)) p.push("amostra inválida");
  if (!r.limitacao?.trim()) p.push("limitação da pesquisa ausente (obrigatória)");
  if (!fonteValida(r.fonte)) p.push("fonte inválida ou pesquisa sem metodologia identificada");
  return p;
}

export type ResultadoImovelBairro = {
  status: "ok" | "sem-pesquisa";
  /** Registro exatamente do escopo pedido (bairro pedido = bairro do registro). */
  registro: RegistroIndiceImovel | null;
  /** Só quando pediram bairro e só há cidade: contexto rotulado, NÃO substitui. */
  contextoCidade: RegistroIndiceImovel | null;
  lacunas: Lacuna[];
  nota: string;
};

const NOTA = "Índice de pesquisa identificada (preço anunciado/observado conforme a metodologia da fonte), não é preço de contrato fechado nem avaliação de imóvel específico.";

export function consultarImovelBairro(
  registros: RegistroIndiceImovel[],
  consulta: { municipioNome: string; uf: string; bairro?: string; tipo: "aluguel" | "venda" },
): ResultadoImovelBairro {
  const validos = registros.filter((r) => problemasDoRegistroImovel(r).length === 0);
  const daCidade = validos
    .filter((r) => r.uf === consulta.uf.toUpperCase() && r.tipo === consulta.tipo &&
      normalizarNome(r.municipioNome) === normalizarNome(consulta.municipioNome))
    .sort((a, b) => b.periodo.localeCompare(a.periodo));

  const bairroPedido = consulta.bairro?.trim() ? normalizarNome(consulta.bairro) : null;
  const exato = bairroPedido
    ? daCidade.find((r) => r.bairro !== null && normalizarNome(r.bairro) === bairroPedido)
    : daCidade.find((r) => r.bairro === null);

  if (exato) return { status: "ok", registro: exato, contextoCidade: null, lacunas: [], nota: NOTA };

  const contextoCidade = bairroPedido ? (daCidade.find((r) => r.bairro === null) ?? null) : null;
  const onde = bairroPedido
    ? `bairro ${consulta.bairro} em ${consulta.municipioNome}/${consulta.uf.toUpperCase()}`
    : `${consulta.municipioNome}/${consulta.uf.toUpperCase()}`;
  return {
    status: "sem-pesquisa", registro: null, contextoCidade, nota: NOTA,
    lacunas: [{ status: "sem-dado",
      motivo: `Sem índice de ${consulta.tipo} de pesquisa identificada para ${onde}. Não estimamos por cidade vizinha, outro bairro nem índice nacional${contextoCidade ? "; o índice da cidade aparece só como contexto rotulado, não como valor do bairro" : ""}.` }],
  };
}

/** Loader CSV (`;`): municipio;uf;bairro;periodo;tipo;valor_m2;variacao_12m;amostra
 *  Bairro vazio = cidade. Fonte e limitação vêm do cadastro da pesquisa. */
export function parseImovelCsv(csv: string, fonte: FonteIdentificada, limitacao: string):
  { registros: RegistroIndiceImovel[]; descartadas: number } {
  const linhas = csv.replace(/^﻿/, "").split(/\r?\n/).filter((l) => l.trim());
  const cab = linhas[0]?.split(";").map((c) => c.trim().toLowerCase()) ?? [];
  for (const c of ["municipio", "uf", "bairro", "periodo", "tipo", "valor_m2"])
    if (!cab.includes(c)) throw new Error(`CSV de índice imobiliário sem coluna ${c}; formato mudou = parar, não adivinhar.`);
  const idx = new Map(cab.map((c, i) => [c, i]));
  const cel = (p: string[], c: string) => (idx.has(c) ? p[idx.get(c)!]?.trim() ?? "" : "");
  const registros: RegistroIndiceImovel[] = []; let descartadas = 0;
  for (const linha of linhas.slice(1)) {
    const p = linha.split(";");
    const bairro = cel(p, "bairro");
    const variacao = cel(p, "variacao_12m"), amostra = cel(p, "amostra");
    const r: RegistroIndiceImovel = {
      municipioNome: cel(p, "municipio"), uf: cel(p, "uf").toUpperCase(),
      bairro: bairro ? bairro : null, periodo: cel(p, "periodo"),
      tipo: cel(p, "tipo").toLowerCase() as RegistroIndiceImovel["tipo"],
      valorM2: parseNumeroBr(cel(p, "valor_m2")) ?? NaN,
      variacao12MesesPercentual: variacao ? parseNumeroBr(variacao) : null,
      amostra: amostra ? parseNumeroBr(amostra) : null,
      fonte, limitacao,
    };
    if (problemasDoRegistroImovel(r).length) descartadas++; else registros.push(r);
  }
  return { registros, descartadas };
}
