/**
 * Item 14 — Escola por escola (INEP/Ideb/evasão/infraestrutura/repasses).
 * Cada indicador carrega ano, fonte oficial e limitação próprios; escola sem
 * dado = lacuna POR INDICADOR (nunca zero, nunca média da rede disfarçada).
 * Comparação só entre mesmo indicador e mesmo ano — o resto é recusado.
 * Loader CSV documentado abaixo; arquivo real do INEP entra por adaptador do
 * coordenador mapeando colunas, sem mudar este núcleo.
 */
import { fonteValida, parseNumeroBr, type FonteIdentificada, type Lacuna } from "./fonte";

export type IndicadorEscola = {
  chave: "ideb" | "evasao" | "infraestrutura" | "repasses";
  rotulo: string;
  valor: number | null;
  unidade: string;
  ano: number | null;
  fonte: FonteIdentificada | null;
  limitacao: string;
  lacuna: Lacuna | null;
};
export type Escola = {
  codigoInep: string; nome: string; municipioNome: string; uf: string;
  municipioIbgeId?: number; rede?: string;
  indicadores: IndicadorEscola[];
};

export const LIMITACOES: Record<IndicadorEscola["chave"], string> = {
  ideb: "Ideb combina proficiência e fluxo do ano de referência; escola sem Ideb divulgado (participação insuficiente etc.) fica sem nota — não é zero.",
  evasao: "Taxa de abandono/evasão do Censo Escolar do ano indicado; definição é a da fonte, não comparável com séries de outra metodologia.",
  infraestrutura: "Itens declarados no Censo Escolar; declaração da escola, sem vistoria — ausência de item pode ser não-resposta.",
  repasses: "Valor repassado no período/ano indicado pela fonte; repasse não é gasto executado nem prova de aplicação na escola.",
};

const FAIXAS: Record<string, [number, number]> = { ideb: [0, 10], evasao: [0, 100], infraestrutura: [0, 100], repasses: [0, Number.MAX_SAFE_INTEGER] };

export function indicador(chave: IndicadorEscola["chave"], rotulo: string, unidade: string,
  valor: number | null, ano: number | null, fonte: FonteIdentificada | null): IndicadorEscola {
  const base = { chave, rotulo, unidade, limitacao: LIMITACOES[chave] };
  const [min, max] = FAIXAS[chave];
  if (valor === null || !Number.isFinite(valor) || valor < min || valor > max || !ano || !fonteValida(fonte) || fonte?.natureza !== "oficial") {
    return { ...base, valor: null, ano, fonte: fonteValida(fonte) ? fonte : null,
      lacuna: { status: "sem-dado", motivo: valor !== null && (valor < min || valor > max)
        ? `Valor fora da faixa possível (${min}–${max}) descartado; não exibido nem convertido em zero.`
        : `Sem ${rotulo} oficial divulgado para esta escola no ano consultado.` } };
  }
  return { ...base, valor, ano, fonte, lacuna: null };
}

/**
 * CSV (`;`, decimal com vírgula): codigo_inep;nome;municipio;uf;ano;
 * ideb;evasao_pct;infraestrutura_pct;repasses_reais — célula vazia = lacuna.
 */
export function parseEscolasCsv(csv: string, fonte: FonteIdentificada): { escolas: Escola[]; descartadas: number } {
  const linhas = csv.replace(/^﻿/, "").split(/\r?\n/).filter((l) => l.trim());
  const cab = linhas[0]?.split(";").map((c) => c.trim().toLowerCase()) ?? [];
  for (const c of ["codigo_inep", "nome", "municipio", "uf", "ano"])
    if (!cab.includes(c)) throw new Error(`CSV de escolas sem coluna ${c}; formato mudou = parar, não adivinhar.`);
  const idx = new Map(cab.map((c, i) => [c, i]));
  const campo = (p: string[], c: string) => (idx.has(c) ? p[idx.get(c)!]?.trim() ?? "" : "");
  const escolas: Escola[] = []; let descartadas = 0;
  for (const linha of linhas.slice(1)) {
    const p = linha.split(";");
    const ano = Number(campo(p, "ano"));
    if (!campo(p, "codigo_inep") || !campo(p, "nome") || !/^[A-Z]{2}$/.test(campo(p, "uf").toUpperCase()) ||
        !Number.isInteger(ano) || ano < 2000 || ano > 2100) { descartadas++; continue; }
    escolas.push({ codigoInep: campo(p, "codigo_inep"), nome: campo(p, "nome"),
      municipioNome: campo(p, "municipio"), uf: campo(p, "uf").toUpperCase(),
      rede: campo(p, "rede") || undefined,
      indicadores: [
        indicador("ideb", "Ideb", "pontos (0–10)", parseNumeroBr(campo(p, "ideb")), ano, fonte),
        indicador("evasao", "Evasão/abandono", "%", parseNumeroBr(campo(p, "evasao_pct")), ano, fonte),
        indicador("infraestrutura", "Infraestrutura declarada", "% de itens", parseNumeroBr(campo(p, "infraestrutura_pct")), ano, fonte),
        indicador("repasses", "Repasses", "R$/ano", parseNumeroBr(campo(p, "repasses_reais")), ano, fonte),
      ] });
  }
  return { escolas, descartadas };
}

export function consultarEscolas(escolas: Escola[], consulta: { municipioNome: string; uf: string }):
  { status: "ok" | "sem-dados"; escolas: Escola[]; lacunas: Lacuna[] } {
  const achadas = escolas.filter((e) => e.uf === consulta.uf.toUpperCase() &&
    e.municipioNome.toLowerCase() === consulta.municipioNome.toLowerCase());
  return achadas.length
    ? { status: "ok", escolas: achadas, lacunas: [] }
    : { status: "sem-dados", escolas: [], lacunas: [{ status: "sem-dado",
        motivo: `Nenhuma escola importada de fonte oficial (INEP/Censo) para ${consulta.municipioNome}/${consulta.uf.toUpperCase()}; lacuna de coleta, não ausência de escolas.` }] };
}

/** Comparação recusada fora de mesmo indicador + mesmo ano + ambos com valor. */
export function compararEscolas(a: Escola, b: Escola, chave: IndicadorEscola["chave"]):
  { status: "ok"; ano: number; diferenca: number } | { status: "recusado"; lacuna: Lacuna } {
  const ia = a.indicadores.find((i) => i.chave === chave);
  const ib = b.indicadores.find((i) => i.chave === chave);
  if (!ia || !ib || ia.valor === null || ib.valor === null || ia.ano === null || ia.ano !== ib.ano) {
    return { status: "recusado", lacuna: { status: "nao-calculado",
      motivo: "Comparação só com o mesmo indicador, no mesmo ano e com valor divulgado nas duas escolas." } };
  }
  return { status: "ok", ano: ia.ano, diferenca: Math.round((ia.valor - ib.valor) * 100) / 100 };
}
