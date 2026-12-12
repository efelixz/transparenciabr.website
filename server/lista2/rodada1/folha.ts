import { CEILING_CENTS, CEILING_REFERENCE, TRIAGE_CAVEAT, evaluateRemuneration } from "../../supersalary/ceiling";
import { fonteOficialUrl, type Envelope } from "./tipos";

/**
 * Item 4 — Folha / supersalários acima do teto constitucional.
 * Só entra registro PUBLICADO em fonte oficial (portal de transparência do
 * órgão, CNJ, TCU etc.) via loader; a saída é construída campo a campo para
 * nenhum dado pessoal além do publicado (CPF, endereço, conta) vazar mesmo
 * se o loader trouxer. Teto parametrizado com fonte, reusando
 * server/supersalary/ceiling.ts. Acima do teto aqui é ALERTA DE TRIAGEM:
 * verbas indenizatórias e exceções legais decidem a conclusão.
 */
export interface TetoParametrizado {
  tetoCents: number;
  fonte: string;
  fonteUrl: string | null;
  vigencia: string | null;
}

export const TETO_PADRAO: TetoParametrizado = {
  tetoCents: CEILING_CENTS,
  fonte: CEILING_REFERENCE,
  fonteUrl: null,
  vigencia: null,
};

export interface FolhaRegistroPublicado {
  nomePublicado: string;
  orgao: string;
  cargo: string;
  periodo: string; // ex.: "2026-11"
  brutoCents: number;
  indenizatorioCents?: number;
  fonteUrl: string;
  [extra: string]: unknown; // ignorado na saída de propósito
}

export interface SupersalarioItem {
  nomePublicado: string;
  orgao: string;
  cargo: string;
  periodo: string;
  brutoCents: number;
  indenizatorioCents: number;
  totalCents: number;
  excessoCents: number;
  fonteUrl: string;
}

export interface FolhaDados {
  teto: TetoParametrizado;
  analisados: number;
  descartadosSemFonteOficial: number;
  acimaDoTeto: SupersalarioItem[];
  ressalva: string;
}

export function resumirSupersalarios(
  registros: FolhaRegistroPublicado[],
  teto: TetoParametrizado = TETO_PADRAO,
): Envelope<FolhaDados> {
  if (!Number.isSafeInteger(teto.tetoCents) || teto.tetoCents <= 0)
    throw new RangeError("tetoCents deve ser inteiro positivo em centavos.");
  const lacunas: string[] = [];
  if (!teto.fonteUrl || !teto.vigencia)
    lacunas.push("Teto sem URL oficial/vigência confirmadas nesta coleta; confirme o subsídio do STF vigente no Diário Oficial antes de publicar conclusões.");

  let descartados = 0;
  const acima: SupersalarioItem[] = [];
  for (const r of registros) {
    const fonteUrl = fonteOficialUrl(r.fonteUrl);
    if (!fonteUrl || !r.nomePublicado || !r.orgao || !r.cargo || !r.periodo) { descartados++; continue; }
    const avaliacao = evaluateRemuneration(
      { grossCents: r.brutoCents, indemnityCents: r.indenizatorioCents ?? 0 },
      teto.tetoCents,
    );
    if (avaliacao.status !== "acima_do_teto") continue;
    acima.push({
      nomePublicado: r.nomePublicado, orgao: r.orgao, cargo: r.cargo, periodo: r.periodo,
      brutoCents: avaliacao.grossCents, indenizatorioCents: avaliacao.indemnityCents,
      totalCents: avaliacao.totalCents, excessoCents: avaliacao.excessCents, fonteUrl,
    });
  }
  acima.sort((a, b) => b.excessoCents - a.excessoCents);
  if (descartados)
    lacunas.push(`${descartados} registro(s) descartados por falta de fonte oficial publicada ou de órgão/cargo/período.`);
  if (!registros.length)
    lacunas.push("Nenhum registro de folha publicado foi carregado; lista vazia é lacuna de coleta, não prova de que ninguém passa do teto.");

  return {
    status: registros.length && !lacunas.length ? "ok" : registros.length ? "parcial" : "lacuna",
    fonte: "Folha publicada pelo órgão em portal oficial (por registro, ver fonteUrl)",
    fonteUrl: teto.fonteUrl,
    periodo: registros[0]?.periodo ?? null,
    limitacoes: [
      TRIAGE_CAVEAT,
      "Só são exibidos nome, órgão, cargo, período e valores já publicados oficialmente; nenhum outro dado pessoal.",
      "Órgãos que não publicam folha nominal não aparecem — ausência aqui não é atestado de conformidade.",
    ],
    lacunas,
    dados: { teto, analisados: registros.length, descartadosSemFonteOficial: descartados, acimaDoTeto: acima, ressalva: TRIAGE_CAVEAT },
  };
}
