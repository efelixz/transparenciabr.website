/**
 * Lista 3, Rodada 4 (itens 16–20) — componentes prontos para o coordenador
 * montar (ver docs/LISTA3_RODADA4.md para as ligações exatas).
 */
export { default as CursosGratuitos } from "./CursosGratuitos";
export type { CursoItem, CursosDados } from "./CursosGratuitos";
export { default as FarmaciaPopular } from "./FarmaciaPopular";
export type {
  EstoqueItem,
  FarmaciaPopularDados,
  MedicamentoItem,
  UnidadeItem,
} from "./FarmaciaPopular";
export { default as Vacinacao } from "./Vacinacao";
export type { CampanhaItem, PostoItem, RegraVacinalItem, VacinacaoDados } from "./Vacinacao";
export { default as ColetaLixo } from "./ColetaLixo";
export type { ColetaDados, RegistroColetaItem } from "./ColetaLixo";
export { default as ZeladoriaCidada, ResumoZeladoria, CATEGORIAS_ZELADORIA_UI } from "./ZeladoriaCidada";
export type { EnvioZeladoria, ResumoZeladoriaDados } from "./ZeladoriaCidada";
export { BlocoLacuna, EstadoCarregando, LinhaFonte, formatarData } from "./comum";
export type { FonteOficial, Lacuna } from "./comum";
