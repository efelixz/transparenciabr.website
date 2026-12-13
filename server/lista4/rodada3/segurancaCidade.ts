/**
 * Item 14 — Segurança da cidade: ocorrência só oficial, com definição do
 * indicador, período e fonte. Sem ranking sensacionalista, sem nota, sem
 * linguagem de medo: rótulo/denominação com termo sensacionalista é recusado
 * (use o termo oficial neutro da fonte). Taxa por habitante só com população
 * oficial do MESMO ano do período e fórmula visível; sem isso, só a contagem
 * oficial (ou lacuna) — taxa nunca é estimada com população de outro ano.
 */
import {
  anoValido, lacunaNaoCalculado, lacunaSemDado, problemasDaFonte, problemasDoMunicipio,
  type FonteOficial, type Lacuna, type MunicipioRef,
} from "./fonte";

export const FORMULA_TAXA_100_MIL =
  "taxa por 100 mil habitantes = 100.000 × (ocorrências oficiais no período) ÷ (população oficial do mesmo ano).";

/** Termos de medo/sensacionalismo recusados em rótulo ou definição exibida. */
export const TERMOS_SENSACIONALISTAS = [
  "cidade mais violenta", "mais violenta", "mais perigosa", "epidemia de violencia",
  "banho de sangue", "guerra urbana", "terror", "capital do crime", "terra sem lei",
] as const;

const normalizar = (s: string) =>
  s.normalize("NFD").replace(/[̀-ͯ]/g, "").toLowerCase().trim();

export function termoSensacionalista(texto: string): string | null {
  const t = normalizar(texto ?? "");
  return TERMOS_SENSACIONALISTAS.find((termo) => t.includes(termo)) ?? null;
}

export interface PopulacaoOficial {
  valor: number;
  ano: number;
  fonte: FonteOficial;
}

export interface OcorrenciaOficial {
  indicadorId: string;
  /** Nome oficial neutro do indicador (ex.: termo da base oficial). */
  nome: string;
  municipio: MunicipioRef;
  /** Ano do período de referência das ocorrências. */
  ano: number | null;
  /** Rótulo do período como na fonte (ex.: "janeiro a dezembro de 2024"). */
  periodoRotulo: string;
  definicao: string;
  /** Contagem oficial no período; null = lacuna, não zero. */
  ocorrencias: number | null;
  populacao: PopulacaoOficial | null;
  fonte: FonteOficial | null;
}

export interface SegurancaIndicador {
  indicadorId: string;
  nome: string;
  ano: number;
  periodoRotulo: string;
  definicao: string;
  ocorrencias: number;
  /** null sem população oficial do mesmo ano — taxa não calculada. */
  taxaPor100Mil: number | null;
  formulaTaxa: string;
  populacaoUsada: PopulacaoOficial | null;
  fonte: FonteOficial;
  lacunas: Lacuna[];
}

export interface SegurancaCidade {
  status: "ok" | "parcial" | "lacuna";
  municipio: MunicipioRef;
  ano: number;
  /** Na ordem recebida/catálogo — deliberadamente NÃO ordenado por valor. */
  indicadores: SegurancaIndicador[];
  /** Ranking é recusado por desenho; campo existe para a UI declarar isso. */
  ranking: null;
  notaRanking: string;
  recusados: { indicadorId: string; motivos: string[] }[];
  lacunas: Lacuna[];
}

export const NOTA_SEM_RANKING =
  "Não ordenamos cidades por ocorrência nem criamos ranking de segurança: definições e registros variam entre bases/anos, e ranking sensacionalista não informa. Mostramos o indicador oficial, o período, a definição e a fonte.";

export function montarSegurancaCidade(
  registros: OcorrenciaOficial[],
  consulta: { municipio: MunicipioRef; ano: number },
): SegurancaCidade {
  const problemas = [...problemasDoMunicipio(consulta.municipio),
    ...(anoValido(consulta.ano) ? [] : ["ano da consulta inválido"])];
  if (problemas.length) throw new Error(`Segurança da cidade recusada: ${problemas.join("; ")}.`);

  const indicadores: SegurancaIndicador[] = [];
  const recusados: SegurancaCidade["recusados"] = [];
  for (const r of registros ?? []) {
    if (r.municipio?.codigoIbge !== consulta.municipio.codigoIbge || r.ano !== consulta.ano) continue;
    const motivos: string[] = [];
    if (!r.indicadorId?.trim() || !r.nome?.trim()) motivos.push("indicador sem id/nome oficial");
    if (!r.periodoRotulo?.trim()) motivos.push("ocorrência sem período identificado — recusada");
    if (!r.definicao?.trim()) motivos.push("ocorrência sem definição do indicador — recusada");
    if (r.ocorrencias === null || r.ocorrencias === undefined ||
        !Number.isInteger(r.ocorrencias) || r.ocorrencias < 0)
      motivos.push("contagem oficial ausente/inválida — lacuna, não zero");
    motivos.push(...problemasDaFonte(r.fonte));
    const termo = termoSensacionalista(`${r.nome ?? ""} ${r.definicao ?? ""}`);
    if (termo) motivos.push(`linguagem sensacionalista recusada ("${termo}") — use o termo oficial neutro da fonte`);
    if (motivos.length) { recusados.push({ indicadorId: r.indicadorId ?? "(sem id)", motivos }); continue; }

    const lacunas: Lacuna[] = [];
    let taxa: number | null = null;
    let populacaoUsada: PopulacaoOficial | null = null;
    const pop = r.populacao;
    if (pop && pop.ano === consulta.ano && Number.isFinite(pop.valor) && pop.valor > 0 &&
        problemasDaFonte(pop.fonte).length === 0) {
      taxa = ((r.ocorrencias as number) / pop.valor) * 100_000;
      populacaoUsada = pop;
    } else {
      lacunas.push(lacunaNaoCalculado(
        pop && pop.ano !== consulta.ano
          ? `Taxa por habitante não calculada: população disponível é de ${pop.ano} e o período das ocorrências é ${consulta.ano} — taxa só com população oficial do mesmo ano.`
          : "Taxa por habitante não calculada: sem população oficial do mesmo ano com fonte identificada. Mostramos só a contagem oficial."));
    }
    indicadores.push({
      indicadorId: r.indicadorId, nome: r.nome, ano: consulta.ano, periodoRotulo: r.periodoRotulo,
      definicao: r.definicao, ocorrencias: r.ocorrencias as number, taxaPor100Mil: taxa,
      formulaTaxa: FORMULA_TAXA_100_MIL, populacaoUsada, fonte: r.fonte as FonteOficial, lacunas,
    });
  }

  const lacunas: Lacuna[] = indicadores.flatMap((i) => i.lacunas);
  if (!indicadores.length)
    lacunas.push(lacunaSemDado(
      `Sem ocorrência oficial importada para ${consulta.municipio.nome}/${consulta.municipio.uf} em ${consulta.ano} — lacuna de coleta, não significa zero ocorrências.`));
  return {
    status: !indicadores.length ? "lacuna" : lacunas.length || recusados.length ? "parcial" : "ok",
    municipio: consulta.municipio, ano: consulta.ano, indicadores,
    ranking: null, notaRanking: NOTA_SEM_RANKING, recusados, lacunas,
  };
}

/** Ranking de segurança é recusado por desenho (teste trava este comportamento). */
export function rankingSegurancaCidade(): { status: "recusado"; lacuna: Lacuna } {
  return { status: "recusado", lacuna: lacunaNaoCalculado(NOTA_SEM_RANKING) };
}
