/**
 * Loaders reais padrão da ligação (itens 21–30), sobre a infraestrutura que
 * já existe — sem tabela nova, sem envio externo além das leituras oficiais
 * já usadas pelo site (Siconfi) e do banco próprio:
 * - orçamento: fetchRreo (server/fiscal/siconfi) Anexos 01/02, esfera M;
 * - contratos/ranking/aditivos/rastro: public_contracts (PNCP importado);
 * - combustível: repositório ANP existente (tabela da camada local);
 * - transporte: registro verificado do piloto SP (outras cidades = lacuna);
 * - indicadores/itens/etapas de pagamento: SEM loader padrão — lacuna
 *   nomeada até a importação oficial de cada área (docs/LISTA50_RODADA3.md).
 * Pool e fetch são injetáveis para teste sem banco/rede.
 */
import { fetchRreo, type RreoRow } from "../../fiscal/siconfi";
import { getPgPool } from "../../postgres/client";
import { criarRepositorioCombustivelPg, type PoolMinimo } from "../../local/combustivelRepositorio";
import { TRANSPORTE_SAO_PAULO_SP } from "../../local/transporte";
import { adaptarContratoCompleto, adaptarContratosCidade, type LinhaContratoPncp } from "./adaptadoresPncp";
import { FONTE_SICONFI } from "./orcamentoLigado";
import type { LoadersRodada3 } from "./tipos";

const COLUNAS_CONTRATO =
  "pncp_id, organization_name, supplier_name, supplier_cnpj, supplier_type, contract_object, " +
  "initial_value::text AS initial_value, global_value::text AS global_value, state, city, " +
  "publication_date::text AS publication_date, signing_date::text AS signing_date, " +
  "start_date::text AS start_date, end_date::text AS end_date, source_url, collected_at";

export interface DepsLoadersPadrao {
  pool?: PoolMinimo;
  buscarRreo?: typeof fetchRreo;
  hojeIso?: () => string;
}

export function criarLoadersPadrao(deps: DepsLoadersPadrao = {}): LoadersRodada3 {
  const pool = () => deps.pool ?? (getPgPool() as unknown as PoolMinimo);
  const buscarRreo = deps.buscarRreo ?? fetchRreo;
  const hoje = deps.hojeIso ?? (() => new Date().toISOString().slice(0, 10));

  const contratosDaCidade = async (nome: string, uf: string): Promise<LinhaContratoPncp[]> => {
    const { rows } = await pool().query(
      `SELECT ${COLUNAS_CONTRATO} FROM public_contracts
       WHERE state = $1 AND lower(city) = lower($2)
       ORDER BY signing_date DESC NULLS LAST, publication_date DESC
       LIMIT 5000`,
      [uf, nome],
    );
    return rows as LinhaContratoPncp[];
  };

  return {
    orcamentoLinhas: async ({ municipio, ano, bimestre }) => {
      const base = { year: ano, period: bimestre, ibgeCode: Number(municipio.codigoIbge), sphere: "M" as const };
      const [receita, despesa]: [RreoRow[], RreoRow[]] = await Promise.all([
        buscarRreo({ ...base, annex: "RREO-Anexo 01" }),
        buscarRreo({ ...base, annex: "RREO-Anexo 02" }),
      ]);
      return { receita, despesa, fonte: FONTE_SICONFI(hoje()) };
    },

    contratosCidade: async ({ municipio }) =>
      adaptarContratosCidade(await contratosDaCidade(municipio.nome, municipio.uf)),

    // Aditivos não são importados hoje: adaptarContratoCompleto marca
    // aditivos=null e o alerta responde "não calculado" por contrato.
    contratosCompletos: async ({ municipio }) =>
      (await contratosDaCidade(municipio.nome, municipio.uf)).map(adaptarContratoCompleto),

    contratoPorId: async (idPncp) => {
      const { rows } = await pool().query(
        `SELECT ${COLUNAS_CONTRATO} FROM public_contracts WHERE pncp_id = $1 LIMIT 1`,
        [idPncp],
      );
      return rows.length ? adaptarContratoCompleto(rows[0] as LinhaContratoPncp) : null;
    },

    combustivel: (consulta) => criarRepositorioCombustivelPg(pool()).consultarCidade(consulta),

    transporteRegistros: [TRANSPORTE_SAO_PAULO_SP],

    // Sem loader padrão (lacuna nomeada): indicadores (DATASUS/INEP/MJSP/
    // SNIS), itens de compra PNCP e etapas origem/pagamento/entrega do
    // rastro dependem de importação oficial ainda não existente nesta base.
  };
}
