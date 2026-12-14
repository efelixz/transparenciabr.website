/**
 * Lista 50 · Rodada 3 (itens 21–30) — camada de LIGAÇÃO da página de
 * município. Os núcleos puros já existem (lista4 rodadas 1/3/4, camada
 * local ANP/transporte); o que faltava era ligá-los a loaders reais com
 * estados honestos por seção. Esta pasta só contém arquivos novos: nada
 * aqui edita módulos compartilhados — o coordenador monta as rotas em
 * server/index.ts e a página em client/App.tsx (docs/LISTA50_RODADA3.md).
 *
 * Regras que a ligação impõe (código, não texto):
 * - dado de OUTRO município nunca entra na página pedida (anti-piloto:
 *   São Paulo não vaza para outra cidade; divergência vira lacuna);
 * - seção sem loader/fonte responde lacuna nomeada, nunca zero nem
 *   estimativa; erro de uma seção não derruba as outras;
 * - contratado ≠ pago, etapas do rastro nunca somadas, alerta de aditivo
 *   não declara irregularidade, comparação sem vencedora — herdado dos
 *   núcleos lista4 e reafirmado nos rótulos desta camada.
 */
import type { FonteOficial, Lacuna, MunicipioRef } from "../../lista4/rodada3/fonte";
import type { ContratoOficial } from "../../lista4/rodada1/contrato";
import type { RegistroContratoCidade } from "../../lista4/rodada1/rankingCidade";
import type { ItemCompraOficial } from "../../lista4/rodada1/precoReferencia";
import type { RegistroEtapa } from "../../lista4/rodada1/rastro";
import type { RreoRow } from "../../fiscal/siconfi";
import type { IndicadorOficial } from "../../lista4/rodada3/fonte";
import type { RegistroEducacaoCidade } from "../../lista4/rodada3/educacaoCidade";
import type { OcorrenciaOficial } from "../../lista4/rodada3/segurancaCidade";
import type { RegistroTransporteCidade } from "../../local/transporte";
import type { ConsultaCombustivelCidade, ResultadoConsultaCombustivel } from "../../local/combustivelRepositorio";

export type { FonteOficial, Lacuna, MunicipioRef };

/** Envelope honesto de cada seção da página (itens 21–30). */
export interface Secao<T> {
  status: "ok" | "parcial" | "lacuna" | "indisponivel";
  dados: T | null;
  lacunas: Lacuna[];
}

export const secaoLacuna = <T>(motivo: string): Secao<T> => ({
  status: "lacuna",
  dados: null,
  lacunas: [{ status: "sem-dado", motivo }],
});

export const secaoIndisponivel = <T>(motivo: string): Secao<T> => ({
  status: "indisponivel",
  dados: null,
  lacunas: [{ status: "indisponivel", motivo }],
});

/** Consulta comum das seções municipais. */
export interface ConsultaCidade {
  municipio: MunicipioRef;
  ano: number;
}

/**
 * Loaders injetáveis da ligação. Loader ausente = seção em lacuna nomeada
 * (nunca dado inventado). Os padrões reais estão em loadersPadrao.ts.
 */
export interface LoadersRodada3 {
  /** Item 22 — linhas cruas RREO Anexos 01/02 (Siconfi) do ente/ano/bimestre. */
  orcamentoLinhas?: (c: ConsultaCidade & { bimestre: number }) =>
    Promise<{ receita: RreoRow[]; despesa: RreoRow[]; fonte: FonteOficial }>;
  /** Item 23 — contratos PNCP do município/ano já adaptados p/ ranking. */
  contratosCidade?: (c: ConsultaCidade) =>
    Promise<{ registros: RegistroContratoCidade[]; semDataAssinatura: number }>;
  /** Item 25 — contratos completos (com aditivos quando a fonte traz). */
  contratosCompletos?: (c: ConsultaCidade) => Promise<ContratoOficial[]>;
  /** Item 24 — contrato por id PNCP, p/ documentar a etapa empenho/contrato. */
  contratoPorId?: (idPncp: string) => Promise<ContratoOficial | null>;
  /** Item 24 — etapas oficiais do rastro (origem/pagamento/entrega). */
  etapasRastro?: (titulo: string) => Promise<RegistroEtapa[]>;
  /** Item 26 — itens de compra oficial comparáveis. */
  itensCompra?: (c: ConsultaCidade) => Promise<ItemCompraOficial[]>;
  /** Item 27 — consulta ANP agregada (repositório existente). */
  combustivel?: (c: ConsultaCombustivelCidade) => Promise<ResultadoConsultaCombustivel>;
  /** Item 28 — registros de transporte validados por cidade (hoje: só SP). */
  transporteRegistros?: RegistroTransporteCidade[];
  /** Item 29 — indicadores oficiais por área. */
  indicadores?: {
    saude?: (c: ConsultaCidade) => Promise<IndicadorOficial[]>;
    educacao?: (c: ConsultaCidade & { etapa: string; rede: string }) => Promise<RegistroEducacaoCidade[]>;
    seguranca?: (c: ConsultaCidade) => Promise<OcorrenciaOficial[]>;
    saneamento?: (c: ConsultaCidade) => Promise<IndicadorOficial[]>;
  };
  /** Item 30 — indicadores de um indicador/ano para várias cidades. */
  indicadoresComparacao?: (c: { indicadorId: string; ano: number; municipios: MunicipioRef[] }) =>
    Promise<IndicadorOficial[]>;
}
