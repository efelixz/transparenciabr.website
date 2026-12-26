/**
 * Lista 2, Rodada 4 (itens 16–20) — componentes prontos para o coordenador
 * montar (ver docs/LISTA2_RODADA4.md para as ligações exatas).
 */
export { default as MeioAmbienteRegiao } from "./MeioAmbienteRegiao";
export type { IndicadorAmbientalItem, MeioAmbienteDados } from "./MeioAmbienteRegiao";
export { default as JovemCidadao } from "./JovemCidadao.tsx";
export { TRILHA_PRIMEIRO_VOTO, progressoTrilha } from "./jovemCidadao.ts";
export type { PassoTrilha } from "./jovemCidadao.ts";
export { default as RankingTransparencia } from "./RankingTransparencia";
export type { RankingDados, ResultadoRanking } from "./RankingTransparencia";
export { TermoGlossario, TextoComGlossario } from "./TermoGlossario";
export { GLOSSARIO, buscarTermo, ligarTermos } from "./glossario";
export type { SegmentoTexto, TermoGlossario as TermoGlossarioTipo } from "./glossario";
export { decidirRegistroPwa, registrarPwaLista2 } from "./registrarPwa";
