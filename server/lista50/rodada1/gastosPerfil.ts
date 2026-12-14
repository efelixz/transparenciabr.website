import {
  PUBLIC_SPENDING_CATEGORY_LABELS,
  STRUCTURE_CATEGORIES,
  type PublicSpendingCategory,
  type PublicSpendingGap,
  type PublicSpendingProfile,
  type PublicSpendingRecord,
} from "@shared/public-spending";
import {
  groupRecordsByCategory,
  personalRecords,
  structureRecords,
  validateRecords,
} from "../../postgres/publicSpending";
import { avaliarIdadeDados } from "./idadeDados";
import type { IdadeDadosFonte } from "./contratos";

/**
 * Item 9 — gastos públicos por pessoa, ligados ao perfil.
 *
 * Adapta o PublicSpendingProfile existente (rota
 * GET /api/politicos/:slug/gastos-publicos + client GastosPublicos)
 * para uma visão por categoria ligada ao slug do perfil:
 * - categorias NUNCA somadas entre si: não existe campo de total
 *   geral nesta visão (subtotal só dentro da mesma categoria e do
 *   mesmo período, rotulado);
 * - estrutura do órgão separada e rotulada como estrutura, nunca
 *   misturada ao gasto pessoal;
 * - lacunas (sigilo, sem fonte, aguardando importação) preservadas;
 * - registro sem fonte oficial https é rejeitado pela validação
 *   existente (validateRecords) — número sem fonte não entra;
 * - idade dos dados por fonte acompanha a visão (item 10).
 */

export interface SubtotalCategoriaPeriodo {
  periodo: string;
  /** Soma SOMENTE desta categoria neste período. */
  subtotalCentavos: number;
  registros: number;
}

export interface CategoriaGastosPerfil {
  categoria: PublicSpendingCategory;
  rotulo: string;
  /** true = custo da estrutura/órgão, não da pessoa. */
  estrutura: boolean;
  registros: PublicSpendingRecord[];
  subtotaisPorPeriodo: SubtotalCategoriaPeriodo[];
}

export interface GastosLigadosAoPerfil {
  slug: string;
  pessoa: string;
  /** Categorias pessoais, na ordem do contrato compartilhado. */
  pessoais: CategoriaGastosPerfil[];
  /** Categorias de estrutura, sempre separadas e rotuladas. */
  estrutura: CategoriaGastosPerfil[];
  lacunas: PublicSpendingGap[];
  /** Idade dos dados por fonte oficial presente nos registros. */
  idadePorFonte: IdadeDadosFonte[];
  notaMetodologica: string;
  // Propositalmente SEM totalGeral: categorias não se somam.
}

const ORDEM_CATEGORIAS = Object.keys(
  PUBLIC_SPENDING_CATEGORY_LABELS,
) as PublicSpendingCategory[];

function montarCategorias(
  registros: PublicSpendingRecord[],
): CategoriaGastosPerfil[] {
  const agrupados = groupRecordsByCategory(registros);
  return ORDEM_CATEGORIAS.filter((categoria) => agrupados[categoria]?.length).map(
    (categoria) => {
      const daCategoria = agrupados[categoria] ?? [];
      const porPeriodo = new Map<string, SubtotalCategoriaPeriodo>();
      for (const registro of daCategoria) {
        const atual = porPeriodo.get(registro.period) ?? {
          periodo: registro.period,
          subtotalCentavos: 0,
          registros: 0,
        };
        atual.subtotalCentavos += registro.amountCents;
        atual.registros += registro.recordCount;
        porPeriodo.set(registro.period, atual);
      }
      return {
        categoria,
        rotulo: PUBLIC_SPENDING_CATEGORY_LABELS[categoria],
        estrutura: STRUCTURE_CATEGORIES.has(categoria),
        registros: daCategoria,
        subtotaisPorPeriodo: [...porPeriodo.values()].sort((a, b) =>
          a.periodo.localeCompare(b.periodo),
        ),
      };
    },
  );
}

export function ligarGastosAoPerfil(
  perfil: PublicSpendingProfile,
  agora: Date = new Date(),
): GastosLigadosAoPerfil {
  const registros = validateRecords(perfil.records);
  const fontes = new Map<string, { url: string; coletadoEm: string }>();
  for (const registro of registros) {
    const atual = fontes.get(registro.sourceName);
    // Idade pela coleta mais recente daquela fonte neste perfil.
    if (!atual || registro.collectedAt > atual.coletadoEm) {
      fontes.set(registro.sourceName, {
        url: registro.sourceUrl,
        coletadoEm: registro.collectedAt,
      });
    }
  }
  return {
    slug: perfil.slug,
    pessoa: perfil.personName,
    pessoais: montarCategorias(personalRecords(registros)),
    estrutura: montarCategorias(structureRecords(registros)),
    lacunas: perfil.gaps,
    idadePorFonte: [...fontes.entries()].map(([fonte, dados]) =>
      avaliarIdadeDados(
        { fonte, fonteUrl: dados.url, coletadoEm: dados.coletadoEm, cadenciaDias: 30 },
        agora,
      ),
    ),
    notaMetodologica: perfil.methodologyNote,
  };
}
