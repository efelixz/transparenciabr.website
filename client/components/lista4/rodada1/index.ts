/** Lista 4 · Rodada 1 — componentes prontos p/ o coordenador ligar em página/rota.
 * Dados vêm de GET /api/lista4/rodada1/* (ver server/lista4/rodada1/index.ts). */
export { RastroDoReal, ContratoExplicado, AlertaAditivos, RankingEmpresasCidade, PrecoReferencia }
  from "./DinheiroPublico";
export type { RastroDados, ContratoDados, AlertasAditivosDados, RankingCidadeDados, PrecoReferenciaDados }
  from "./DinheiroPublico";
export * from "./comum";
