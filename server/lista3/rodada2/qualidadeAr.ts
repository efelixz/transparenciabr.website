/**
 * Item 10 — Qualidade do ar: índice oficial por estação, com data/hora.
 *
 * Só entra registro de fonte oficial (órgão ambiental/município/estado),
 * com estação identificada, instante da medição, índice, classificação e
 * orientação EXATAMENTE como a fonte publica — aqui não se classifica nem
 * se recomenda por conta própria, e não se faz média entre estações.
 * Sem estação ou sem dado atual (idade > limite declarado), a resposta é
 * lacuna explícita: índice atual = null, NUNCA zero. Dado velho, quando
 * existe, vai separado e rotulado com a data — não vira "atual".
 */
import { fonteValida, normalizarNome, parseNumeroBr, type FonteIdentificada, type Lacuna } from "./fonte";

export type RegistroQualidadeAr = {
  municipioNome: string;
  uf: string;
  estacaoNome: string;
  /** Instante da medição/publicação na fonte, ISO com fuso (ex.: 2026-12-13T09:00:00-03:00). */
  medidoEm: string;
  /** Índice (ex.: IQAr) como publicado; null nunca — ausência é não ter registro. */
  indice: number;
  /** Classificação textual da fonte (ex.: "Boa", "Moderada") — obrigatória. */
  classificacao: string;
  /** Orientação textual da fonte, quando ela publica; null = fonte não orienta. */
  orientacao: string | null;
  poluenteDominante: string | null;
  fonte: FonteIdentificada; // natureza deve ser "oficial"
};

const ISO_INSTANTE = /^\d{4}-\d{2}-\d{2}T\d{2}:\d{2}(:\d{2})?(Z|[+-]\d{2}:\d{2})$/;
export const instanteValido = (v: unknown): v is string =>
  typeof v === "string" && ISO_INSTANTE.test(v) && !Number.isNaN(Date.parse(v));

export function problemasDoRegistroAr(r: Partial<RegistroQualidadeAr>): string[] {
  const p: string[] = [];
  if (!r.municipioNome?.trim() || !/^[A-Z]{2}$/.test(r.uf ?? "")) p.push("município/UF ausentes");
  if (!r.estacaoNome?.trim()) p.push("estação não identificada");
  if (!instanteValido(r.medidoEm)) p.push("medidoEm deve ser ISO com fuso");
  if (!Number.isFinite(r.indice) || (r.indice as number) < 0) p.push("índice inválido");
  if (!r.classificacao?.trim()) p.push("classificação da fonte ausente (não classificamos por conta própria)");
  if (!fonteValida(r.fonte) || r.fonte?.natureza !== "oficial")
    p.push("qualidade do ar exige fonte oficial identificada");
  return p;
}

export type EstacaoAr = RegistroQualidadeAr & { idadeHoras: number };

export type ResultadoQualidadeAr = {
  status: "ok" | "sem-estacao" | "desatualizado";
  /** Estações com dado dentro do limite de idade; vazio = sem índice atual. */
  estacoesAtuais: EstacaoAr[];
  /** Último dado conhecido fora do limite, rotulado — não é índice atual. */
  ultimoConhecido: EstacaoAr | null;
  maxIdadeHoras: number;
  lacunas: Lacuna[];
  nota: string;
};

const NOTA = "Índice, classificação e orientação são os publicados pela fonte oficial da estação, no instante indicado; esta página não classifica o ar nem recomenda conduta por conta própria.";

export function consultarQualidadeAr(
  registros: RegistroQualidadeAr[],
  consulta: { municipioNome: string; uf: string; agora: Date; maxIdadeHoras?: number },
): ResultadoQualidadeAr {
  const maxIdadeHoras = consulta.maxIdadeHoras ?? 24;
  if (!Number.isFinite(maxIdadeHoras) || maxIdadeHoras <= 0 || maxIdadeHoras > 24 * 30)
    throw new Error("maxIdadeHoras fora de 0–720");
  const validos = registros
    .filter((r) => problemasDoRegistroAr(r).length === 0)
    .filter((r) => r.uf === consulta.uf.toUpperCase() &&
      normalizarNome(r.municipioNome) === normalizarNome(consulta.municipioNome))
    // Medição "no futuro" é erro de fonte/relógio: descarta, não exibe como atual.
    .filter((r) => Date.parse(r.medidoEm) <= consulta.agora.getTime())
    .sort((a, b) => Date.parse(b.medidoEm) - Date.parse(a.medidoEm));

  // Uma linha por estação: a medição mais recente de cada uma.
  const porEstacao = new Map<string, RegistroQualidadeAr>();
  for (const r of validos)
    if (!porEstacao.has(normalizarNome(r.estacaoNome))) porEstacao.set(normalizarNome(r.estacaoNome), r);

  const comIdade: EstacaoAr[] = [...porEstacao.values()].map((r) => ({
    ...r, idadeHoras: Math.round(((consulta.agora.getTime() - Date.parse(r.medidoEm)) / 3_600_000) * 10) / 10,
  })).sort((a, b) => a.idadeHoras - b.idadeHoras);

  if (!comIdade.length) {
    return { status: "sem-estacao", estacoesAtuais: [], ultimoConhecido: null, maxIdadeHoras, nota: NOTA,
      lacunas: [{ status: "sem-dado",
        motivo: `Sem estação oficial de qualidade do ar com dado importado para ${consulta.municipioNome}/${consulta.uf.toUpperCase()}. Sem medição, não há índice — ausência não é ar limpo nem índice zero.` }] };
  }
  const atuais = comIdade.filter((e) => e.idadeHoras <= maxIdadeHoras);
  if (!atuais.length) {
    const ultimo = comIdade[0];
    return { status: "desatualizado", estacoesAtuais: [], ultimoConhecido: ultimo, maxIdadeHoras, nota: NOTA,
      lacunas: [{ status: "indisponivel",
        motivo: `Dado mais recente é de ${ultimo.medidoEm} (estação ${ultimo.estacaoNome}, ${ultimo.idadeHoras}h atrás), acima do limite de ${maxIdadeHoras}h p/ chamar de atual. Índice atual não é exibido.` }] };
  }
  const velhas = comIdade.filter((e) => e.idadeHoras > maxIdadeHoras);
  return {
    status: "ok", estacoesAtuais: atuais, ultimoConhecido: null, maxIdadeHoras, nota: NOTA,
    lacunas: velhas.map((e) => ({ status: "indisponivel" as const,
      motivo: `Estação ${e.estacaoNome} sem dado atual (último em ${e.medidoEm}); fora da lista de atuais.` })),
  };
}

/** Loader CSV (`;`): municipio;uf;estacao;medido_em;indice;classificacao;orientacao;poluente
 *  Fonte oficial vem do cadastro do órgão. */
export function parseQualidadeArCsv(csv: string, fonte: FonteIdentificada):
  { registros: RegistroQualidadeAr[]; descartadas: number } {
  const linhas = csv.replace(/^﻿/, "").split(/\r?\n/).filter((l) => l.trim());
  const cab = linhas[0]?.split(";").map((c) => c.trim().toLowerCase()) ?? [];
  for (const c of ["municipio", "uf", "estacao", "medido_em", "indice", "classificacao"])
    if (!cab.includes(c)) throw new Error(`CSV de qualidade do ar sem coluna ${c}; formato mudou = parar, não adivinhar.`);
  const idx = new Map(cab.map((c, i) => [c, i]));
  const cel = (p: string[], c: string) => (idx.has(c) ? p[idx.get(c)!]?.trim() ?? "" : "");
  const registros: RegistroQualidadeAr[] = []; let descartadas = 0;
  for (const linha of linhas.slice(1)) {
    const p = linha.split(";");
    const orientacao = cel(p, "orientacao"), poluente = cel(p, "poluente");
    const r: RegistroQualidadeAr = {
      municipioNome: cel(p, "municipio"), uf: cel(p, "uf").toUpperCase(),
      estacaoNome: cel(p, "estacao"), medidoEm: cel(p, "medido_em"),
      indice: parseNumeroBr(cel(p, "indice")) ?? NaN,
      classificacao: cel(p, "classificacao"),
      orientacao: orientacao ? orientacao : null,
      poluenteDominante: poluente ? poluente : null,
      fonte,
    };
    if (problemasDoRegistroAr(r).length) descartadas++; else registros.push(r);
  }
  return { registros, descartadas };
}
