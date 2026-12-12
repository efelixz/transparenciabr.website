/**
 * Alvos da coleta do pacote de ajuste fiscal de dezembro de 2026.
 *
 * Fatos verificados em fontes oficiais/agências oficiais em 2026-12-12
 * (ver docs/EC143_2026_AJUSTE_FISCAL.md):
 * - PEC 26/2026 (Senado): aprovada em 10/12/2026, 1º turno 68x7 e
 *   2º turno 66x8; Câmara 1º turno 356x116 (+3 abstenções) em 10/12 e
 *   2º turno 362x121 (+2 abstenções) em 11/12; promulgada como
 *   Emenda Constitucional 143/2026 em 11/12/2026.
 * - PL 6155/2026: Câmara 361x122 (+2 abstenções) em 09/12/2026; Senado
 *   47x25 em 10/12/2026 com mudanças; Câmara concluiu a reanálise na
 *   madrugada de 11/12/2026 e o texto seguiu para sanção presidencial.
 *   O placar dessa última votação da Câmara não foi informado nas
 *   fontes consultadas — por isso NÃO consta aqui como placar esperado.
 *
 * Este módulo só prepara a janela e o registro dos alvos: a coleta em
 * si continua sendo `importNominalVotes`, idempotente, sem rodar contra
 * produção nesta rodada.
 */
export const AJUSTE_FISCAL_2026_WINDOW = { start: "2026-12-09", end: "2026-12-12" } as const;

export type AjusteFiscal2026Matter = {
  house: "camara" | "senado";
  type: string;
  number: string;
  year: string;
  label: string;
  expectedVotes: Array<{ date: string; turn: string; favor: number; against: number; abstentions?: number }>;
};

export const AJUSTE_FISCAL_2026_MATTERS: AjusteFiscal2026Matter[] = [
  {
    house: "senado",
    type: "PEC",
    number: "26",
    year: "2026",
    label: "PEC 26/2026 (Senado) → EC 143/2026",
    expectedVotes: [
      { date: "2026-12-10", turn: "1º turno", favor: 68, against: 7 },
      { date: "2026-12-10", turn: "2º turno", favor: 66, against: 8 },
    ],
  },
  {
    house: "camara",
    type: "PEC",
    number: "26",
    year: "2026",
    label: "PEC 26/2026 (Câmara) → EC 143/2026",
    expectedVotes: [
      { date: "2026-12-10", turn: "1º turno", favor: 356, against: 116, abstentions: 3 },
      { date: "2026-12-11", turn: "2º turno", favor: 362, against: 121, abstentions: 2 },
    ],
  },
  {
    house: "camara",
    type: "PL",
    number: "6155",
    year: "2026",
    label: "PL 6155/2026 (Câmara) — Cide-Digital, CSLL e IR sobre títulos",
    expectedVotes: [{ date: "2026-12-09", turn: "texto-base", favor: 361, against: 122, abstentions: 2 }],
  },
  {
    house: "senado",
    type: "PL",
    number: "6155",
    year: "2026",
    label: "PL 6155/2026 (Senado) — volta à Câmara, concluído em 11/12/2026",
    expectedVotes: [{ date: "2026-12-10", turn: "texto-base com mudanças", favor: 47, against: 25 }],
  },
];

/** Opções de janela para `pnpm db:pg:import:votes -- --ajuste-fiscal-2026`. */
export function ajusteFiscal2026CliWindow() {
  return { start: AJUSTE_FISCAL_2026_WINDOW.start, end: AJUSTE_FISCAL_2026_WINDOW.end };
}
