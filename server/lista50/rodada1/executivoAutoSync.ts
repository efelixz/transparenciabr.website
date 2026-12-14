import type { ExecutiveImportOptions } from "../../postgres/importExecutiveOffices";

/**
 * Item 2 — Executivo completo no auto-sync, agendável.
 *
 * Hoje o auto-sync (server/postgres/autoSync.ts, arquivo compartilhado
 * que esta rodada NÃO edita) roda só o passo leve do Planalto
 * (`tseYears: [], exPresidentes: false, mesas: false` — e, pelo padrão
 * do importador, autoridades ligadas). Este módulo entrega o plano
 * completo em cadências, pronto para o dono do auto-sync registrar:
 *
 * - diária: presidente/vice/ministros (Planalto) + primeira/segunda-dama
 *   + STF/PGR/BCB (autoridades) — páginas leves, uma por fonte, falha
 *   de uma vira lacuna nomeada sem derrubar as demais;
 * - semanal: + mesas da Câmara/Senado e ex-presidentes (Senado consulta
 *   cargo a cargo; galeria é paginada);
 * - eleitoral: + TSE consulta_cand dos anos do ciclo (ZIP completo;
 *   rodar em eleição/retificação, não todo dia).
 *
 * Nada aqui agenda sozinho: `passosExecutivoAgendaveis()` devolve os
 * descritores (nome, cron sugerido, opções) para registro no
 * auto-sync/worker pelo responsável pelo arquivo compartilhado.
 */

export type CadenciaExecutivo = "diaria" | "semanal" | "eleitoral";

export interface PassoExecutivoAgendavel {
  /** Nome estável do passo, no padrão dos passos do auto-sync. */
  step: string;
  cadencia: CadenciaExecutivo;
  /** Cron sugerido (America/Sao_Paulo, como o auto-sync atual). */
  cronSugerido: string;
  /** Rótulo do relatório em import_reports. */
  importer: string;
  opcoes: ExecutiveImportOptions;
  descricao: string;
}

/**
 * Anos TSE do ciclo: eleição geral mais recente e a anterior.
 * Gerais ocorrem a cada 4 anos em anos ≡ 2 (mod 4) — 2022, 2026…;
 * o chamador pode fixar os anos explicitamente quando houver
 * retificação fora do ciclo.
 */
export function anosTseDoCiclo(anoAtual: number): number[] {
  const geral = anoAtual - (((anoAtual - 2) % 4) + 4) % 4;
  return [geral, geral - 4];
}

export function opcoesExecutivoPorCadencia(
  cadencia: CadenciaExecutivo,
  anoAtual: number = new Date().getFullYear(),
  anosTse?: number[],
): ExecutiveImportOptions {
  switch (cadencia) {
    case "diaria":
      return { tseYears: [], ministros: true, exPresidentes: false, mesas: false, autoridades: true };
    case "semanal":
      return { tseYears: [], ministros: true, exPresidentes: true, mesas: true, autoridades: true };
    case "eleitoral":
      return {
        tseYears: anosTse?.length ? anosTse : anosTseDoCiclo(anoAtual),
        ministros: true,
        exPresidentes: true,
        mesas: true,
        autoridades: true,
      };
  }
}

export function passosExecutivoAgendaveis(
  anoAtual: number = new Date().getFullYear(),
): PassoExecutivoAgendavel[] {
  return [
    {
      step: "executive_offices_planalto",
      cadencia: "diaria",
      cronSugerido: "0 9,20 * * *",
      importer: "executivo:cargos",
      opcoes: opcoesExecutivoPorCadencia("diaria", anoAtual),
      descricao:
        "Presidente, vice, ministros, primeira/segunda-dama e autoridades de topo (STF/PGR/BCB) das fontes oficiais. É o passo diário atual ampliado com autoridades explícitas.",
    },
    {
      step: "executive_offices_mesas_expresidentes",
      cadencia: "semanal",
      cronSugerido: "30 6 * * 1",
      importer: "executivo:mesas-ex-presidentes",
      opcoes: opcoesExecutivoPorCadencia("semanal", anoAtual),
      descricao:
        "Semanal: presidências da Câmara/Senado (APIs das casas) e galeria de ex-presidentes, além do conteúdo diário.",
    },
    {
      step: "executive_offices_tse_eleitoral",
      cadencia: "eleitoral",
      cronSugerido: "0 5 1 1,7 *",
      importer: "executivo:tse-eleitoral",
      opcoes: opcoesExecutivoPorCadencia("eleitoral", anoAtual),
      descricao:
        "Eleitoral (semestral + sob demanda em eleição/retificação): eleitos do Executivo no TSE consulta_cand dos anos do ciclo, além do conteúdo semanal. ZIP completo do TSE — não é passo diário.",
    },
  ];
}

/**
 * Executor do passo completo com o importador existente injetável
 * (testável sem rede/banco). Sem injeção, importa dinamicamente o
 * importador real — nenhuma reimplementação da coleta.
 */
export type ImportadorExecutivo = (
  opcoes: ExecutiveImportOptions,
) => Promise<unknown>;

export async function executarPassoExecutivo(
  cadencia: CadenciaExecutivo,
  importar?: ImportadorExecutivo,
  anoAtual: number = new Date().getFullYear(),
): Promise<{ cadencia: CadenciaExecutivo; opcoes: ExecutiveImportOptions; resumo: unknown }> {
  const opcoes = opcoesExecutivoPorCadencia(cadencia, anoAtual);
  const fn =
    importar ??
    (async (opts: ExecutiveImportOptions) => {
      const modulo = await import("../../postgres/importExecutiveOffices");
      return modulo.importExecutiveOffices(opts);
    });
  const resumo = await fn(opcoes);
  return { cadencia, opcoes, resumo };
}
