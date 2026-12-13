/**
 * Item 9 — Trânsito/deslocamento.
 *
 * Três camadas separadas, nunca misturadas:
 * 1) Tempo perdido ESTIMADO a partir dos minutos que o usuário informa, com
 *    premissas visíveis (dias úteis/mês, meses/ano) — é conta sobre a rotina
 *    declarada, não medição de trânsito da cidade.
 * 2) Dado de trânsito da cidade: só registro oficial/aberto identificado
 *    (fonte oficial obrigatória, com data de referência); sem registro,
 *    lacuna — nunca número de aplicativo/notícia apresentado como oficial.
 * 3) Promessa de mobilidade: só com fonte oficial (órgão, prazo declarado
 *    quando a fonte declara); promessa sem fonte não entra.
 */
import { arred2, dataIsoValida, fonteValida, normalizarNome, parseNumeroBr,
         type FonteIdentificada, type Lacuna } from "./fonte";

/* ---------- 1) estimativa de tempo (cálculo puro) ---------- */

export type EntradaTempo = {
  minutosIda: number;
  minutosVolta: number;
  /** Premissa editável (padrão 22, declarado na resposta). */
  diasUteisMes?: number;
  /** Premissa editável (padrão 12, declarado na resposta). */
  mesesAno?: number;
  /** Cenário alternativo (min/dia ida+volta) p/ comparar economia de tempo. */
  minutosDiaAlternativo?: number;
  /** Valor da hora informado p/ custo de oportunidade estimado (R$/h). */
  valorHora?: number;
};

export type ResultadoTempo = {
  status: "estimativa";
  aviso: string;
  minutosDia: number;
  horasMes: number;
  horasAno: number;
  /** Horas/ano em dias de 24h e em dias úteis de 8h (leituras rotuladas). */
  dias24hAno: number;
  diasUteis8hAno: number;
  custoOportunidadeAno: number | null;
  cenarioAlternativo: { minutosDia: number; horasAno: number; horasEconomizadasAno: number } | null;
  premissas: string[];
  limitacoes: string[];
};

export function validarEntradaTempo(e: Partial<EntradaTempo>): string[] {
  const p: string[] = [];
  const num = (v: unknown, nome: string, min: number, max: number) => {
    if (!Number.isFinite(v) || (v as number) < min || (v as number) > max)
      p.push(`${nome} fora de ${min}–${max}`);
  };
  num(e.minutosIda, "minutosIda", 0, 720);
  num(e.minutosVolta, "minutosVolta", 0, 720);
  if (Number.isFinite(e.minutosIda) && Number.isFinite(e.minutosVolta) &&
      (e.minutosIda as number) + (e.minutosVolta as number) <= 0)
    p.push("ida + volta deve ser maior que zero");
  if (e.diasUteisMes !== undefined) num(e.diasUteisMes, "diasUteisMes", 1, 31);
  if (e.mesesAno !== undefined) num(e.mesesAno, "mesesAno", 1, 12);
  if (e.minutosDiaAlternativo !== undefined) num(e.minutosDiaAlternativo, "minutosDiaAlternativo", 0, 1440);
  if (e.valorHora !== undefined) num(e.valorHora, "valorHora", 0.01, 100_000);
  return p;
}

export function estimarTempoDeslocamento(e: EntradaTempo): ResultadoTempo {
  const problemas = validarEntradaTempo(e);
  if (problemas.length) throw new Error(`Entrada inválida: ${problemas.join("; ")}`);
  const diasUteis = e.diasUteisMes ?? 22;
  const meses = e.mesesAno ?? 12;
  const minutosDia = e.minutosIda + e.minutosVolta;
  const horasAno = (minutosDia * diasUteis * meses) / 60;
  return {
    status: "estimativa",
    aviso: "Estimativa sobre a rotina que você informou — não é medição do trânsito da sua cidade nem tempo garantido em nenhum trajeto.",
    minutosDia,
    horasMes: arred2((minutosDia * diasUteis) / 60),
    horasAno: arred2(horasAno),
    dias24hAno: arred2(horasAno / 24),
    diasUteis8hAno: arred2(horasAno / 8),
    custoOportunidadeAno: e.valorHora !== undefined ? arred2(horasAno * e.valorHora) : null,
    cenarioAlternativo: e.minutosDiaAlternativo !== undefined
      ? { minutosDia: e.minutosDiaAlternativo,
          horasAno: arred2((e.minutosDiaAlternativo * diasUteis * meses) / 60),
          horasEconomizadasAno: arred2(horasAno - (e.minutosDiaAlternativo * diasUteis * meses) / 60) }
      : null,
    premissas: [
      `${e.minutosIda} min de ida + ${e.minutosVolta} min de volta, como informados, todos os dias úteis.`,
      `${diasUteis} dias úteis/mês × ${meses} meses/ano (premissas editáveis; férias, feriados e home office mudam a conta).`,
      ...(e.valorHora !== undefined
        ? [`Custo de oportunidade usa o valor-hora informado (R$ ${arred2(e.valorHora)}/h); é leitura ilustrativa, não salário perdido comprovado.`]
        : []),
    ],
    limitacoes: [
      "Não usa dado de trânsito em tempo real, rota nem horário de pico: dias atípicos não entram.",
      "Tempo em transporte público/caminhada pode ser usado p/ outras coisas; 'perdido' é o rótulo da conta, não juízo sobre o seu deslocamento.",
    ],
  };
}

/* ---------- 2) dado oficial de trânsito + 3) promessas com fonte ---------- */

export type RegistroTransito = {
  municipioNome: string; uf: string;
  indicador: string; valor: number; unidade: string;
  /** Data de referência do dado na fonte (ISO). */
  dataReferencia: string;
  fonte: FonteIdentificada; // natureza deve ser "oficial"
};

export type PromessaMobilidade = {
  titulo: string; orgao: string;
  municipioNome: string; uf: string;
  /** Prazo exatamente como declarado na fonte; null = fonte não declara prazo. */
  prazoDeclarado: string | null;
  statusDeclarado: string | null;
  fonte: FonteIdentificada; // natureza deve ser "oficial"
};

export function problemasDoRegistroTransito(r: Partial<RegistroTransito>): string[] {
  const p: string[] = [];
  if (!r.municipioNome?.trim() || !/^[A-Z]{2}$/.test(r.uf ?? "")) p.push("município/UF ausentes");
  if (!r.indicador?.trim() || !r.unidade?.trim()) p.push("indicador/unidade ausentes");
  if (!Number.isFinite(r.valor)) p.push("valor inválido");
  if (!dataIsoValida(r.dataReferencia)) p.push("data de referência ISO inválida");
  if (!fonteValida(r.fonte) || r.fonte?.natureza !== "oficial")
    p.push("dado de trânsito exige fonte oficial identificada");
  return p;
}

export function problemasDaPromessa(pm: Partial<PromessaMobilidade>): string[] {
  const p: string[] = [];
  if (!pm.titulo?.trim() || !pm.orgao?.trim()) p.push("título/órgão ausentes");
  if (!pm.municipioNome?.trim() || !/^[A-Z]{2}$/.test(pm.uf ?? "")) p.push("município/UF ausentes");
  if (!fonteValida(pm.fonte) || pm.fonte?.natureza !== "oficial")
    p.push("promessa de mobilidade só entra com fonte oficial");
  return p;
}

export type ResultadoTransitoCidade = {
  status: "ok" | "sem-dado-oficial";
  registros: RegistroTransito[];
  promessas: PromessaMobilidade[];
  lacunas: Lacuna[];
  nota: string;
};

export function consultarTransitoCidade(
  registros: RegistroTransito[],
  promessas: PromessaMobilidade[],
  consulta: { municipioNome: string; uf: string },
): ResultadoTransitoCidade {
  const daCidade = <T extends { municipioNome: string; uf: string }>(lista: T[]) =>
    lista.filter((r) => r.uf === consulta.uf.toUpperCase() &&
      normalizarNome(r.municipioNome) === normalizarNome(consulta.municipioNome));
  const regs = daCidade(registros.filter((r) => problemasDoRegistroTransito(r).length === 0))
    .sort((a, b) => b.dataReferencia.localeCompare(a.dataReferencia));
  const proms = daCidade(promessas.filter((p) => problemasDaPromessa(p).length === 0));
  const lacunas: Lacuna[] = [];
  if (!regs.length) lacunas.push({ status: "sem-dado",
    motivo: `Sem dado oficial/aberto de trânsito importado para ${consulta.municipioNome}/${consulta.uf.toUpperCase()}. Não usamos número de aplicativo ou notícia como se fosse oficial.` });
  if (!proms.length) lacunas.push({ status: "sem-dado",
    motivo: "Sem promessa de mobilidade com fonte oficial cadastrada para a cidade; promessa sem fonte não é exibida." });
  return {
    status: regs.length ? "ok" : "sem-dado-oficial",
    registros: regs, promessas: proms, lacunas,
    nota: "Dado de trânsito e promessa só aparecem com fonte oficial e data; a estimativa de tempo perdido é conta separada, sobre a rotina informada.",
  };
}

/** Loader CSV (`;`): municipio;uf;indicador;valor;unidade;data_referencia — fonte oficial do cadastro. */
export function parseTransitoCsv(csv: string, fonte: FonteIdentificada):
  { registros: RegistroTransito[]; descartadas: number } {
  const linhas = csv.replace(/^﻿/, "").split(/\r?\n/).filter((l) => l.trim());
  const cab = linhas[0]?.split(";").map((c) => c.trim().toLowerCase()) ?? [];
  for (const c of ["municipio", "uf", "indicador", "valor", "unidade", "data_referencia"])
    if (!cab.includes(c)) throw new Error(`CSV de trânsito sem coluna ${c}; formato mudou = parar, não adivinhar.`);
  const idx = new Map(cab.map((c, i) => [c, i]));
  const cel = (p: string[], c: string) => p[idx.get(c)!]?.trim() ?? "";
  const registros: RegistroTransito[] = []; let descartadas = 0;
  for (const linha of linhas.slice(1)) {
    const p = linha.split(";");
    const r: RegistroTransito = {
      municipioNome: cel(p, "municipio"), uf: cel(p, "uf").toUpperCase(),
      indicador: cel(p, "indicador"), valor: parseNumeroBr(cel(p, "valor")) ?? NaN,
      unidade: cel(p, "unidade"), dataReferencia: cel(p, "data_referencia"), fonte,
    };
    if (problemasDoRegistroTransito(r).length) descartadas++; else registros.push(r);
  }
  return { registros, descartadas };
}
