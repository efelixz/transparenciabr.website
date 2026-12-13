/**
 * Item 13 — Educação da cidade: IDEB e matrícula só oficiais (INEP), com ano,
 * etapa e rede. IDEB é bianual (anos de referência ímpares): ano sem IDEB é
 * lacuna explícita — NÃO interpolamos, NÃO repetimos o ano anterior, NÃO
 * estimamos. Série exibida contém só pontos observados/divulgados.
 */
import {
  anoValido, lacunaNaoCalculado, lacunaSemDado, problemasDaFonte, problemasDoMunicipio,
  type FonteOficial, type Lacuna, type MunicipioRef,
} from "./fonte";

export type EtapaEducacao =
  | "anos-iniciais-fundamental" | "anos-finais-fundamental" | "ensino-medio"
  | "educacao-infantil" | "ensino-fundamental" | "eja";
export type RedeEducacao = "municipal" | "estadual" | "federal" | "privada" | "publica" | "total";

export interface RegistroEducacaoCidade {
  tipo: "ideb" | "matricula";
  municipio: MunicipioRef;
  ano: number | null;
  etapa: EtapaEducacao | null;
  rede: RedeEducacao | null;
  valor: number | null;
  unidade: string;
  definicao: string;
  fonte: FonteOficial | null;
}

export const LIMITACAO_IDEB =
  "IDEB combina proficiência e fluxo escolar do ano de referência e é divulgado a cada dois anos pelo INEP; " +
  "município/etapa/rede sem IDEB divulgado (ex.: participação insuficiente) fica sem nota — não é zero e não é interpolado.";
export const LIMITACAO_MATRICULA =
  "Matrículas declaradas no Censo Escolar/INEP do ano indicado, na etapa e rede indicadas; matrícula não é frequência nem conclusão.";

export function problemasDoRegistroEducacao(r: Partial<RegistroEducacaoCidade>): string[] {
  const p: string[] = [...problemasDoMunicipio(r.municipio)];
  if (r.tipo !== "ideb" && r.tipo !== "matricula") p.push("tipo deve ser ideb ou matricula");
  if (!anoValido(r.ano)) p.push("registro sem ano válido — recusado");
  if (!r.etapa) p.push("registro sem etapa — recusado (IDEB/matrícula sem etapa não é comparável)");
  if (!r.rede) p.push("registro sem rede — recusado");
  if (!r.unidade?.trim()) p.push("registro sem unidade — recusado");
  if (!r.definicao?.trim()) p.push("registro sem definição — recusado");
  p.push(...problemasDaFonte(r.fonte));
  if (r.valor === null || r.valor === undefined || !Number.isFinite(r.valor)) {
    p.push("registro sem valor — lacuna, não zero");
  } else if (r.tipo === "ideb" && (r.valor < 0 || r.valor > 10)) {
    p.push("IDEB fora da faixa 0–10 — descartado");
  } else if (r.tipo === "matricula" && (!Number.isInteger(r.valor) || r.valor < 0)) {
    p.push("matrícula deve ser inteiro ≥ 0 — descartado");
  }
  return p;
}

export interface PontoEducacao {
  ano: number;
  valor: number;
  etapa: EtapaEducacao;
  rede: RedeEducacao;
  unidade: string;
  definicao: string;
  fonte: FonteOficial;
}

export interface EducacaoCidade {
  status: "ok" | "parcial" | "lacuna";
  municipio: MunicipioRef;
  anoPedido: number;
  etapa: EtapaEducacao;
  rede: RedeEducacao;
  /** IDEB do ano pedido; null = lacuna (sem interpolação). */
  ideb: PontoEducacao | null;
  /** Só anos com IDEB divulgado (observados), em ordem — sem pontos inventados. */
  serieIdebObservada: PontoEducacao[];
  matricula: PontoEducacao | null;
  recusados: { tipo: string; ano: number | null; motivos: string[] }[];
  lacunas: Lacuna[];
  limitacoes: string[];
}

export function montarEducacaoCidade(
  registros: RegistroEducacaoCidade[],
  consulta: { municipio: MunicipioRef; ano: number; etapa: EtapaEducacao; rede: RedeEducacao },
): EducacaoCidade {
  const problemas = [...problemasDoMunicipio(consulta.municipio),
    ...(anoValido(consulta.ano) ? [] : ["ano da consulta inválido"]),
    ...(consulta.etapa ? [] : ["etapa obrigatória"]), ...(consulta.rede ? [] : ["rede obrigatória"])];
  if (problemas.length) throw new Error(`Educação da cidade recusada: ${problemas.join("; ")}.`);

  const recusados: EducacaoCidade["recusados"] = [];
  const idebPorAno = new Map<number, PontoEducacao>();
  let matricula: PontoEducacao | null = null;
  for (const r of registros ?? []) {
    if (r.municipio?.codigoIbge !== consulta.municipio.codigoIbge) continue;
    if (r.etapa !== consulta.etapa || r.rede !== consulta.rede) continue;
    const motivos = problemasDoRegistroEducacao(r);
    if (motivos.length) { recusados.push({ tipo: r.tipo ?? "?", ano: r.ano ?? null, motivos }); continue; }
    const ponto: PontoEducacao = {
      ano: r.ano as number, valor: r.valor as number, etapa: consulta.etapa, rede: consulta.rede,
      unidade: r.unidade, definicao: r.definicao, fonte: r.fonte as FonteOficial,
    };
    if (r.tipo === "ideb") {
      if (idebPorAno.has(ponto.ano)) {
        recusados.push({ tipo: "ideb", ano: ponto.ano, motivos: ["IDEB duplicado para município/etapa/rede/ano — mantido o primeiro"] });
      } else idebPorAno.set(ponto.ano, ponto);
    } else if (ponto.ano === consulta.ano && !matricula) matricula = ponto;
  }

  const serie = [...idebPorAno.values()].sort((a, b) => a.ano - b.ano);
  const ideb = idebPorAno.get(consulta.ano) ?? null;
  const lacunas: Lacuna[] = [];
  if (!ideb) {
    const anos = serie.map((p) => p.ano);
    lacunas.push(lacunaSemDado(
      `Sem IDEB oficial divulgado para ${consulta.municipio.nome}/${consulta.municipio.uf} (${consulta.etapa}, rede ${consulta.rede}) em ${consulta.ano}. ` +
      `IDEB é bianual: não interpolamos nem repetimos outro ano.` +
      (anos.length ? ` Anos com IDEB divulgado nesta base: ${anos.join(", ")}.` : " Nenhum ano de IDEB importado nesta base ainda.")));
  }
  if (!matricula)
    lacunas.push(lacunaSemDado(
      `Sem matrícula oficial (INEP/Censo Escolar) importada para ${consulta.municipio.nome}/${consulta.municipio.uf} (${consulta.etapa}, rede ${consulta.rede}) em ${consulta.ano} — lacuna, não zero.`));

  return {
    status: ideb && matricula ? "ok" : ideb || matricula || serie.length ? "parcial" : "lacuna",
    municipio: consulta.municipio, anoPedido: consulta.ano, etapa: consulta.etapa, rede: consulta.rede,
    ideb, serieIdebObservada: serie, matricula, recusados, lacunas,
    limitacoes: [LIMITACAO_IDEB, LIMITACAO_MATRICULA],
  };
}

/** Interpolação de IDEB é recusada por desenho — função existe para o teste travar isso. */
export function interpolarIdeb(): { status: "recusado"; lacuna: Lacuna } {
  return {
    status: "recusado",
    lacuna: lacunaNaoCalculado(
      "IDEB é bianual e só existe nos anos divulgados pelo INEP; interpolar, projetar ou repetir o ano anterior inventaria nota. Ano sem divulgação é lacuna."),
  };
}
