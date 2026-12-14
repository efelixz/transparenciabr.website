/**
 * Item 22 — orçamento da cidade LIGADO (Siconfi/RREO).
 * Reusa montarOrcamentoCidade (lista4 rodada3): fórmula visível, total é a
 * linha oficial do anexo, sem total = sem percentual.
 *
 * A ligação não chuta nome de coluna: escolhe entre as colunas QUE VIERAM
 * nos dados (receita realizada até o bimestre; despesa liquidada até o
 * bimestre). Se nenhuma coluna casa, responde lacuna listando as colunas
 * encontradas — nunca percentual sobre coluna errada.
 */
import type { RreoRow } from "../../fiscal/siconfi";
import { montarOrcamentoCidade, type OrcamentoCidade } from "../../lista4/rodada3/orcamentoCidade";
import { secaoLacuna, type ConsultaCidade, type FonteOficial, type LoadersRodada3, type Secao } from "./tipos";

const normalizar = (s: string) =>
  s.normalize("NFD").replace(/[̀-ͯ]/g, "").toLowerCase().replace(/\s+/g, " ").trim();

/** Colunas distintas presentes nas linhas, na ordem de aparição. */
export const colunasPresentes = (linhas: RreoRow[]): string[] => [...new Set(linhas.map((l) => l.coluna))];

/**
 * Escolhe a coluna de execução acumulada até o bimestre entre as presentes.
 * Receita: contém "realizadas" (preferindo "até o bimestre").
 * Despesa: contém "liquidadas" (idem), fora colunas intraorçamentárias.
 */
export function escolherColunaExecucao(linhas: RreoRow[], tipo: "receita" | "despesa"): string | null {
  const colunas = colunasPresentes(linhas);
  const termo = tipo === "receita" ? "realizadas" : "liquidadas";
  const candidatas = colunas.filter((c) => {
    const n = normalizar(c);
    return n.includes(termo) && !n.includes("intra");
  });
  if (!candidatas.length) return null;
  return candidatas.find((c) => normalizar(c).includes("ate o bimestre")) ?? candidatas[0];
}

export async function montarOrcamentoLigado(
  consulta: ConsultaCidade & { bimestre: number },
  loaders: LoadersRodada3,
): Promise<Secao<OrcamentoCidade>> {
  if (!loaders.orcamentoLinhas) {
    return secaoLacuna(
      "Orçamento da cidade (Siconfi/RREO) ainda não ligado a loader nesta base: nenhum valor é exibido sem a coleta oficial — lacuna, não zero.",
    );
  }
  const { receita, despesa, fonte } = await loaders.orcamentoLinhas(consulta);
  const colunaReceita = escolherColunaExecucao(receita, "receita");
  const colunaDespesa = escolherColunaExecucao(despesa, "despesa");
  if (!colunaReceita || !colunaDespesa) {
    const faltou = [
      !colunaReceita ? `receita (colunas no Anexo 01: ${colunasPresentes(receita).join("; ") || "nenhuma linha"})` : null,
      !colunaDespesa ? `despesa (colunas no Anexo 02: ${colunasPresentes(despesa).join("; ") || "nenhuma linha"})` : null,
    ].filter(Boolean).join(" e ");
    return secaoLacuna(
      `RREO coletado sem coluna de execução acumulada identificável para ${faltou}. ` +
      "Sem identificar a coluna certa, não calculamos percentual nem exibimos total de coluna errada.",
    );
  }
  const dados = montarOrcamentoCidade({
    ente: consulta.municipio,
    ano: consulta.ano,
    bimestre: consulta.bimestre,
    receitaLinhas: receita,
    despesaLinhas: despesa,
    colunaReceita,
    colunaDespesa,
    fonte,
  });
  return { status: dados.status === "ok" ? "ok" : dados.status === "parcial" ? "parcial" : "lacuna", dados, lacunas: dados.lacunas };
}

export const FONTE_SICONFI = (coletadoEm: string): FonteOficial => ({
  nome: "Tesouro Nacional — Siconfi (RREO, dados declarados pelo ente)",
  url: "https://apidatalake.tesouro.gov.br/docs/siconfi/",
  coletadoEm,
});
