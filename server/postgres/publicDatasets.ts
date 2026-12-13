/**
 * Datasets reais da API pública/exportação CSV (/api/publico/v1).
 * Só colunas públicas explícitas: nada de e-mail, documento ou JSON
 * interno. CNPJ/CPF nem entram na lista (o csvExport também os
 * removeria). Cobertura = o que a importação oficial já gravou;
 * conjunto vazio devolve lista vazia, nunca dado estimado.
 */
import type { PublicDataset } from "../rodada4/publicApi";
import { pgQuery, type QueryFn } from "./queueStores";

export function createPublicDatasets(query: QueryFn = pgQuery): PublicDataset[] {
  return [
    {
      slug: "politicos",
      title: "Políticos",
      description:
        "Políticos importados das fontes oficiais (Câmara, Senado, TSE, Executivo), com cargo, partido e UF quando a fonte publica.",
      primarySource: "Câmara dos Deputados / Senado Federal / TSE",
      columns: [
        "slug", "nome", "cargo", "partido", "uf", "casa", "situacao",
        "fonte", "fonte_url", "atualizado_em",
      ],
      fetchRows: async (limit, offset) => {
        const { rows } = await query(
          `SELECT slug,
                  display_name AS nome,
                  office_title AS cargo,
                  party_acronym AS partido,
                  state AS uf,
                  source_house AS casa,
                  current_status AS situacao,
                  source AS fonte,
                  source_url AS fonte_url,
                  updated_at AS atualizado_em
             FROM politicians
            ORDER BY slug
            LIMIT $1 OFFSET $2`,
          [limit, offset],
        );
        return rows;
      },
    },
    {
      slug: "contratos",
      title: "Contratos públicos (PNCP)",
      description:
        "Contratos importados do PNCP. Contrato não constitui alerta judicial nem é associado a político sem vínculo verificado.",
      primarySource: "PNCP — Portal Nacional de Contratações Públicas",
      columns: [
        "pncp_id", "orgao", "fornecedor", "objeto", "valor_inicial",
        "valor_global", "uf", "municipio", "publicado_em", "fonte_url",
        "coletado_em",
      ],
      fetchRows: async (limit, offset) => {
        const { rows } = await query(
          `SELECT pncp_id,
                  organization_name AS orgao,
                  supplier_name AS fornecedor,
                  contract_object AS objeto,
                  initial_value AS valor_inicial,
                  global_value AS valor_global,
                  state AS uf,
                  city AS municipio,
                  publication_date AS publicado_em,
                  source_url AS fonte_url,
                  collected_at AS coletado_em
             FROM public_contracts
            ORDER BY publication_date DESC, pncp_id
            LIMIT $1 OFFSET $2`,
          [limit, offset],
        );
        return rows;
      },
    },
  ];
}
