/**
 * Item 11 — Orçamento da cidade em linguagem simples (Siconfi/RREO).
 *
 * Honestidade de classificação: DESPESA se classifica por função de governo
 * (RREO Anexo 02); RECEITA não tem função — entra por categoria econômica
 * (RREO Anexo 01). Rotular receita "por função" seria inventar classificação.
 *
 * Guardas:
 * - total é a linha de total OFICIAL do próprio anexo/coluna; nunca a soma
 *   das linhas (função + subfunção coexistem no Anexo 02 e somar duplicaria);
 * - subfunções e detalhes ficam fora das parcelas (contados e declarados);
 * - sem total oficial (ou total ambíguo/não positivo): valor é exibido,
 *   percentual é null com lacuna — sem total, sem percentual;
 * - fórmula visível em toda parcela; ano, bimestre, ente e coluna identificados;
 * - linha de outro exercício/ente é descartada e contada, nunca misturada;
 * - duplicata exata (mesma conta+valor) conta uma vez; linhas distintas da
 *   mesma função são somadas entre si e isso é declarado (ex.: intra).
 * Reusa: cliente/tipo RreoRow (server/fiscal/siconfi.ts) e a lista de funções
 * de governo já validada em lista2/rodada1/imposto.ts ("para onde vai seu
 * imposto") — mesmo contrato, sem duplicar a lista.
 */
import type { RreoRow } from "../../fiscal/siconfi";
import { FUNCOES_GOVERNO } from "../../lista2/rodada1/imposto";
import {
  anoValido, lacunaNaoCalculado, lacunaSemDado, problemasDaFonte, problemasDoMunicipio,
  type FonteOficial, type Lacuna, type MunicipioRef,
} from "./fonte";

const normalizar = (s: string) =>
  s.normalize("NFD").replace(/[̀-ͯ]/g, "").toLowerCase().replace(/[-–—]/g, " ").replace(/\s+/g, " ").trim();

const FUNCOES_NORM = new Map(FUNCOES_GOVERNO.map((f) => [normalizar(f), f]));

/** Categorias econômicas de receita do RREO Anexo 01 (nível de parcela). */
export const CATEGORIAS_RECEITA = [
  "Receitas Correntes",
  "Receitas de Capital",
  "Receitas Correntes Intraorçamentárias",
  "Receitas de Capital Intraorçamentárias",
] as const;
const CATEGORIAS_NORM = new Map(CATEGORIAS_RECEITA.map((c) => [normalizar(c), c]));

export const FORMULA_PERCENTUAL_ORCAMENTO =
  "percentual da parcela = 100 × (valor da parcela na coluna) ÷ (total oficial do anexo na mesma coluna). " +
  "O total vem da linha de total do próprio RREO — não é a soma das parcelas (somar função + subfunção duplicaria).";

export interface ParcelaOrcamento {
  rotulo: string;
  /** null = sem valor na coluna (lacuna), nunca R$ 0 inventado. */
  valorReais: number | null;
  /** null sem total oficial positivo — sem total, sem percentual. */
  percentualDoTotal: number | null;
  formula: string;
  lacuna: Lacuna | null;
}

export interface BlocoOrcamento {
  anexo: "RREO-Anexo 01" | "RREO-Anexo 02";
  classificacao: "categoria econômica da receita" | "função de governo da despesa";
  coluna: string;
  /** Linha de total oficial do anexo; null = ausente/ambíguo (lacuna). */
  totalOficialReais: number | null;
  rotuloTotalOficial: string | null;
  parcelas: ParcelaOrcamento[];
  /** Linhas de subfunção/detalhe excluídas das parcelas (não somadas). */
  linhasDetalheIgnoradas: number;
  duplicatasExatasIgnoradas: number;
  linhasDeOutroEnteOuExercicioDescartadas: number;
  lacunas: Lacuna[];
}

export interface OrcamentoCidade {
  status: "ok" | "parcial" | "lacuna";
  ente: MunicipioRef;
  ano: number;
  bimestre: number;
  receita: BlocoOrcamento;
  despesa: BlocoOrcamento;
  formula: string;
  fonte: FonteOficial;
  limitacoes: string[];
  lacunas: Lacuna[];
}

export interface EntradaOrcamentoCidade {
  ente: MunicipioRef;
  ano: number;
  bimestre: number;
  /** Linhas cruas do RREO Anexo 01 (receita) já coletadas pelo loader. */
  receitaLinhas: RreoRow[];
  /** Linhas cruas do RREO Anexo 02 (despesa por função/subfunção). */
  despesaLinhas: RreoRow[];
  colunaReceita: string;
  colunaDespesa: string;
  fonte: FonteOficial;
}

function montarBloco(
  linhas: RreoRow[],
  op: {
    anexo: BlocoOrcamento["anexo"];
    classificacao: BlocoOrcamento["classificacao"];
    coluna: string;
    rotulosParcela: Map<string, string>;
    ano: number;
    codigoIbge: string;
  },
): BlocoOrcamento {
  const lacunas: Lacuna[] = [];
  let outroEnte = 0;
  const daColuna = linhas.filter((l) => {
    if (l.coluna !== op.coluna) return false;
    if (l.exercicio !== op.ano || String(l.cod_ibge) !== op.codigoIbge) { outroEnte++; return false; }
    return true;
  });

  // Total oficial: linha "total" do anexo, excluindo "subtotal". Se houver
  // candidatos com valores distintos, é ambíguo: sem total, sem percentual.
  const candidatosTotal = daColuna.filter(
    (l) => /\btotal\b/.test(normalizar(l.conta)) && !/subtotal/.test(normalizar(l.conta)) && l.valor !== null,
  );
  const valoresTotal = [...new Set(candidatosTotal.map((l) => l.valor as number))];
  let totalOficialReais: number | null = null;
  let rotuloTotalOficial: string | null = null;
  if (valoresTotal.length === 1) {
    totalOficialReais = valoresTotal[0];
    rotuloTotalOficial = candidatosTotal[0].conta;
    if (totalOficialReais <= 0) {
      lacunas.push(lacunaNaoCalculado(
        `Total oficial do ${op.anexo} na coluna "${op.coluna}" não é positivo (${totalOficialReais}); percentuais não são calculados.`));
      totalOficialReais = null;
    }
  } else if (valoresTotal.length > 1) {
    lacunas.push(lacunaNaoCalculado(
      `Mais de uma linha de total com valores distintos no ${op.anexo} (coluna "${op.coluna}"): total ambíguo, percentuais não são calculados até o loader identificar a linha certa.`));
  } else {
    lacunas.push(lacunaNaoCalculado(
      `Linha de total oficial ausente no ${op.anexo} (coluna "${op.coluna}"); valores são exibidos sem percentual — somar as parcelas duplicaria função+subfunção.`));
  }

  const porRotulo = new Map<string, number>();
  const semValor = new Set<string>();
  const vistas = new Set<string>();
  let detalheIgnoradas = 0;
  let duplicatas = 0;
  for (const linha of daColuna) {
    const rotulo = op.rotulosParcela.get(normalizar(linha.conta));
    if (!rotulo) {
      // Subfunção/detalhe/total: fora das parcelas, nunca somado.
      if (!/\btotal\b/.test(normalizar(linha.conta))) detalheIgnoradas++;
      continue;
    }
    if (linha.valor === null) { semValor.add(rotulo); continue; }
    const chave = `${linha.cod_conta}|${rotulo}|${linha.valor}`;
    if (vistas.has(chave)) { duplicatas++; continue; }
    vistas.add(chave);
    porRotulo.set(rotulo, (porRotulo.get(rotulo) ?? 0) + linha.valor);
  }

  const parcelas: ParcelaOrcamento[] = [...porRotulo.entries()]
    .map(([rotulo, valorReais]) => ({
      rotulo,
      valorReais,
      percentualDoTotal:
        totalOficialReais !== null ? (valorReais / totalOficialReais) * 100 : null,
      formula: FORMULA_PERCENTUAL_ORCAMENTO,
      lacuna: totalOficialReais === null
        ? lacunaNaoCalculado("Sem total oficial do anexo nesta coluna: percentual não calculado (não estimamos o total somando parcelas).")
        : null,
    }))
    .sort((a, b) => (b.valorReais ?? 0) - (a.valorReais ?? 0));

  for (const rotulo of semValor) {
    if (!porRotulo.has(rotulo)) {
      parcelas.push({
        rotulo, valorReais: null, percentualDoTotal: null, formula: FORMULA_PERCENTUAL_ORCAMENTO,
        lacuna: lacunaSemDado(`"${rotulo}" sem valor na coluna "${op.coluna}" do ${op.anexo}: lacuna, não R$ 0.`),
      });
    }
  }
  if (!parcelas.length)
    lacunas.push(lacunaSemDado(
      `Nenhuma parcela de ${op.classificacao} encontrada no ${op.anexo} (coluna "${op.coluna}") para o ente/exercício pedidos.`));

  return {
    anexo: op.anexo, classificacao: op.classificacao, coluna: op.coluna,
    totalOficialReais, rotuloTotalOficial, parcelas,
    linhasDetalheIgnoradas: detalheIgnoradas,
    duplicatasExatasIgnoradas: duplicatas,
    linhasDeOutroEnteOuExercicioDescartadas: outroEnte,
    lacunas,
  };
}

/** Monta o orçamento; entrada inválida (ente/ano/fonte) é recusada com erro. */
export function montarOrcamentoCidade(entrada: EntradaOrcamentoCidade): OrcamentoCidade {
  const problemas = [
    ...problemasDoMunicipio(entrada.ente),
    ...(anoValido(entrada.ano) ? [] : ["ano do orçamento inválido"]),
    ...(Number.isInteger(entrada.bimestre) && entrada.bimestre >= 1 && entrada.bimestre <= 6
      ? [] : ["bimestre deve estar entre 1 e 6"]),
    ...problemasDaFonte(entrada.fonte),
    ...(entrada.colunaReceita?.trim() ? [] : ["coluna da receita não identificada"]),
    ...(entrada.colunaDespesa?.trim() ? [] : ["coluna da despesa não identificada"]),
  ];
  if (problemas.length) throw new Error(`Orçamento recusado: ${problemas.join("; ")}.`);

  const base = { ano: entrada.ano, codigoIbge: entrada.ente.codigoIbge };
  const receita = montarBloco(entrada.receitaLinhas ?? [], {
    ...base, anexo: "RREO-Anexo 01", classificacao: "categoria econômica da receita",
    coluna: entrada.colunaReceita, rotulosParcela: CATEGORIAS_NORM,
  });
  const despesa = montarBloco(entrada.despesaLinhas ?? [], {
    ...base, anexo: "RREO-Anexo 02", classificacao: "função de governo da despesa",
    coluna: entrada.colunaDespesa, rotulosParcela: FUNCOES_NORM,
  });
  const lacunas = [...receita.lacunas, ...despesa.lacunas];
  const temParcela = receita.parcelas.length + despesa.parcelas.length > 0;
  return {
    status: !temParcela ? "lacuna" : lacunas.length ? "parcial" : "ok",
    ente: entrada.ente, ano: entrada.ano, bimestre: entrada.bimestre,
    receita, despesa, formula: FORMULA_PERCENTUAL_ORCAMENTO, fonte: entrada.fonte,
    limitacoes: [
      "Receita não se classifica por função: ela entra por categoria econômica (Anexo 01); só a despesa é por função de governo (Anexo 02).",
      "Dados declarados pelo próprio ente ao Siconfi/Tesouro Nacional; podem divergir de publicações locais e sofrer retificação.",
      "Subfunções e detalhes do anexo não são somados às funções (isso duplicaria); linhas distintas da mesma função/categoria são somadas entre si e duplicatas exatas contam uma vez.",
      "Percentual é sobre o total oficial do anexo na coluna indicada — não é 'para onde foi o seu imposto' individual.",
    ],
    lacunas,
  };
}
