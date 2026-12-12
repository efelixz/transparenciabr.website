/**
 * Item 15 — Saúde perto de você: UBS/hospitais, repasses e indicadores
 * oficiais via loader. Fila/tempo de espera SÓ com dado oficial datado
 * (valor + data + fonte oficial); sem isso, lacuna — nunca estimativa,
 * nunca "tempo médio" de notícia. Sem dado local: lacuna honesta com
 * orientação de onde a fonte oficial vive (CNES/DATASUS, secretaria).
 * Sem geolocalização obrigatória: recorte é município escolhido.
 */
import { dataIsoValida, fonteValida, type FonteIdentificada, type Lacuna } from "./fonte";

export type EsperaOficial = { valor: number; unidade: "dias" | "horas"; dataReferencia: string; fonte: FonteIdentificada };
export type UnidadeSaude = {
  codigoCnes?: string; nome: string; tipo: "ubs" | "hospital" | "outra";
  municipioNome: string; uf: string; municipioIbgeId?: number; bairro?: string;
  repasses: { periodo: string; valor: number; fonte: FonteIdentificada }[];
  indicadores: { rotulo: string; valor: number; unidade: string; periodo: string; fonte: FonteIdentificada }[];
  espera: EsperaOficial | null;
  lacunas: Lacuna[];
};

/** Espera só sobrevive com valor, data e fonte oficial; o resto vira lacuna. */
export function validarEspera(e: Partial<EsperaOficial> | null | undefined):
  { espera: EsperaOficial | null; lacuna: Lacuna | null } {
  if (e && Number.isFinite(e.valor) && (e.valor as number) >= 0 &&
      (e.unidade === "dias" || e.unidade === "horas") && dataIsoValida(e.dataReferencia) &&
      fonteValida(e.fonte) && e.fonte.natureza === "oficial") {
    return { espera: e as EsperaOficial, lacuna: null };
  }
  return { espera: null, lacuna: { status: "sem-dado",
    motivo: e ? "Tempo de espera recebido sem data/fonte oficial completa foi descartado; não exibimos fila sem dado oficial datado."
             : "Sem dado oficial datado de fila/tempo de espera para esta unidade; não estimamos espera." } };
}

export function normalizarUnidade(u: Omit<UnidadeSaude, "espera" | "lacunas"> & { espera?: Partial<EsperaOficial> | null }): UnidadeSaude {
  const { espera, lacuna } = validarEspera(u.espera);
  const lacunas: Lacuna[] = lacuna ? [lacuna] : [];
  const repasses = u.repasses.filter((r) => r.valor >= 0 && fonteValida(r.fonte) && r.fonte.natureza === "oficial");
  if (!repasses.length) lacunas.push({ status: "sem-dado", motivo: "Sem repasse oficial importado para esta unidade no período; repasse não é gasto executado." });
  const indicadores = u.indicadores.filter((i) => Number.isFinite(i.valor) && fonteValida(i.fonte) && i.fonte.natureza === "oficial");
  if (!indicadores.length) lacunas.push({ status: "sem-dado", motivo: "Sem indicador oficial importado para esta unidade." });
  return { ...u, repasses, indicadores, espera, lacunas };
}

/** CSV (`;`): nome;tipo;municipio;uf;bairro;codigo_cnes — repasse/espera entram por loader próprio datado. */
export function parseUnidadesCsv(csv: string): { unidades: UnidadeSaude[]; descartadas: number } {
  const linhas = csv.replace(/^﻿/, "").split(/\r?\n/).filter((l) => l.trim());
  const cab = linhas[0]?.split(";").map((c) => c.trim().toLowerCase()) ?? [];
  for (const c of ["nome", "tipo", "municipio", "uf"])
    if (!cab.includes(c)) throw new Error(`CSV de unidades de saúde sem coluna ${c}; formato mudou = parar.`);
  const idx = new Map(cab.map((c, i) => [c, i]));
  const campo = (p: string[], c: string) => (idx.has(c) ? p[idx.get(c)!]?.trim() ?? "" : "");
  const unidades: UnidadeSaude[] = []; let descartadas = 0;
  for (const linha of linhas.slice(1)) {
    const p = linha.split(";");
    const tipo = campo(p, "tipo").toLowerCase();
    if (!campo(p, "nome") || !["ubs", "hospital", "outra"].includes(tipo) ||
        !/^[A-Z]{2}$/.test(campo(p, "uf").toUpperCase())) { descartadas++; continue; }
    unidades.push(normalizarUnidade({ nome: campo(p, "nome"), tipo: tipo as UnidadeSaude["tipo"],
      municipioNome: campo(p, "municipio"), uf: campo(p, "uf").toUpperCase(),
      bairro: campo(p, "bairro") || undefined, codigoCnes: campo(p, "codigo_cnes") || undefined,
      repasses: [], indicadores: [], espera: null }));
  }
  return { unidades, descartadas };
}

export const ORIENTACAO_FONTES_SAUDE = [
  { rotulo: "CNES/DATASUS — cadastro oficial de estabelecimentos de saúde", url: "https://cnes.datasus.gov.br/" },
  { rotulo: "Ministério da Saúde (gov.br)", url: "https://www.gov.br/saude/pt-br" },
] as const;

export function consultarSaude(unidades: UnidadeSaude[], consulta: { municipioNome: string; uf: string; tipo?: UnidadeSaude["tipo"] }) {
  const achadas = unidades.filter((u) => u.uf === consulta.uf.toUpperCase() &&
    u.municipioNome.toLowerCase() === consulta.municipioNome.toLowerCase() &&
    (!consulta.tipo || u.tipo === consulta.tipo));
  if (!achadas.length) {
    return { status: "sem-dados" as const, unidades: [] as UnidadeSaude[],
      lacunas: [{ status: "sem-dado" as const, motivo: `Nenhuma unidade importada de fonte oficial para ${consulta.municipioNome}/${consulta.uf.toUpperCase()}; lacuna de coleta, não ausência de serviço. Consulte o CNES/DATASUS e a secretaria municipal de saúde.` }],
      orientacaoFontes: ORIENTACAO_FONTES_SAUDE };
  }
  return { status: "ok" as const, unidades: achadas, lacunas: [] as Lacuna[], orientacaoFontes: ORIENTACAO_FONTES_SAUDE };
}

