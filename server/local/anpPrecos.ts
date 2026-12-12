/**
 * Adaptador (núcleo puro) dos preços de combustíveis da ANP — Série Histórica
 * de Preços de Combustíveis (SHPC), Levantamento de Preços de Combustíveis.
 *
 * A ANP não tem API consultável: publica CSVs estáticos (separador ";",
 * UTF-8 com BOM, decimais com vírgula, datas dd/mm/aaaa), um por recorte.
 * O arquivo de gasolina/etanol das últimas 4 semanas tem dezenas de milhares
 * de linhas, então ele NÃO pode ser baixado no caminho de uma requisição:
 * precisa de um importador agendado que grave o agregado por município.
 * Este módulo é a parte testável localmente desse importador: parse +
 * agregação por município/produto/semana, sem rede e sem banco.
 * O desenho completo (download, tabela, rota, UI) está em docs/CAMADA_LOCAL.md.
 *
 * Cuidados que o código respeita:
 * - é pesquisa por amostra de revendas, não censo: média é da amostra e o
 *   número de coletas acompanha o valor;
 * - unidades diferem por produto (R$/litro, R$/m³, R$/13 kg): nunca agregar
 *   produtos/unidades diferentes juntos;
 * - o CSV não traz código IBGE: município vem por nome (maiúsculas, em geral
 *   sem acento) + UF, e o casamento com o IBGE é responsabilidade do
 *   importador, com registro dos não casados — nunca por semelhança vaga;
 * - "Valor de Compra" vem vazio nos arquivos recentes: ausência não vira zero.
 */

export const ANP_SHPC_FONTE = {
  nome: "ANP · Série Histórica de Preços de Combustíveis (Levantamento de Preços)",
  pagina: "https://www.gov.br/anp/pt-br/centrais-de-conteudo/dados-abertos/serie-historica-de-precos-de-combustiveis",
  /** Arquivos das últimas 4 semanas (janela móvel, reescritos a cada atualização semanal). */
  ultimasQuatroSemanas: {
    gasolinaEtanol: "https://www.gov.br/anp/pt-br/centrais-de-conteudo/dados-abertos/arquivos/shpc/qus/ultimas-4-semanas-gasolina-etanol.csv",
    dieselGnv: "https://www.gov.br/anp/pt-br/centrais-de-conteudo/dados-abertos/arquivos/shpc/qus/ultimas-4-semanas-diesel-gnv.csv",
    glp: "https://www.gov.br/anp/pt-br/centrais-de-conteudo/dados-abertos/arquivos/shpc/qus/ultimas-4-semanas-glp.csv",
  },
} as const;

export type AnpPrecoLinha = {
  uf: string;
  /** Nome do município como vem da ANP (maiúsculas, em geral sem acento). */
  municipioNomeAnp: string;
  produto: string;
  /** Data da coleta em ISO (yyyy-mm-dd). */
  dataColeta: string;
  valorVenda: number;
  valorCompra: number | null;
  unidade: string;
};

const COLUNAS_OBRIGATORIAS = ["Estado - Sigla", "Municipio", "Produto", "Data da Coleta", "Valor de Venda", "Unidade de Medida"] as const;

function parseDecimalBr(value: string | undefined): number | null {
  const texto = (value || "").trim();
  if (!texto) return null;
  const numero = Number(texto.replace(/\./g, "").replace(",", "."));
  return Number.isFinite(numero) ? numero : null;
}

function parseDataBr(value: string | undefined): string | null {
  const match = /^(\d{2})\/(\d{2})\/(\d{4})$/.exec((value || "").trim());
  if (!match) return null;
  const [, dia, mes, ano] = match;
  const data = new Date(Date.UTC(Number(ano), Number(mes) - 1, Number(dia)));
  if (data.getUTCDate() !== Number(dia) || data.getUTCMonth() !== Number(mes) - 1) return null;
  return `${ano}-${mes}-${dia}`;
}

/**
 * Parse do CSV da ANP. Lança erro se o cabeçalho não tiver as colunas
 * esperadas (formato mudou = parar, não adivinhar). Linhas inválidas são
 * contadas em `descartadas`, nunca convertidas em zero.
 */
export function parseAnpCsv(csv: string): { linhas: AnpPrecoLinha[]; descartadas: number } {
  const texto = csv.replace(/^﻿/, "");
  const registros = texto.split(/\r?\n/).filter((linha) => linha.trim() !== "");
  if (!registros.length) throw new Error("CSV da ANP vazio.");
  const cabecalho = registros[0].split(";").map((coluna) => coluna.trim());
  const indice = new Map(cabecalho.map((coluna, posicao) => [coluna, posicao]));
  for (const coluna of COLUNAS_OBRIGATORIAS) {
    if (!indice.has(coluna)) throw new Error(`CSV da ANP sem a coluna esperada: ${coluna}`);
  }
  const campo = (partes: string[], coluna: string) => partes[indice.get(coluna)!]?.trim() || "";

  const linhas: AnpPrecoLinha[] = [];
  let descartadas = 0;
  for (const registro of registros.slice(1)) {
    const partes = registro.split(";");
    const dataColeta = parseDataBr(campo(partes, "Data da Coleta"));
    const valorVenda = parseDecimalBr(campo(partes, "Valor de Venda"));
    const uf = campo(partes, "Estado - Sigla").toUpperCase();
    const municipioNomeAnp = campo(partes, "Municipio");
    const produto = campo(partes, "Produto").toUpperCase();
    const unidade = campo(partes, "Unidade de Medida");
    if (!dataColeta || valorVenda === null || valorVenda <= 0 || !/^[A-Z]{2}$/.test(uf) || !municipioNomeAnp || !produto || !unidade) {
      descartadas += 1;
      continue;
    }
    linhas.push({
      uf,
      municipioNomeAnp,
      produto,
      dataColeta,
      valorVenda,
      valorCompra: indice.has("Valor de Compra") ? parseDecimalBr(campo(partes, "Valor de Compra")) : null,
      unidade,
    });
  }
  return { linhas, descartadas };
}

export type AnpPrecoMunicipio = {
  uf: string;
  municipioNomeAnp: string;
  produto: string;
  unidade: string;
  /** Segunda-feira da semana de coleta (ISO), para comparar semanas iguais. */
  semanaInicio: string;
  coletas: number;
  precoMedio: number;
  precoMinimo: number;
  precoMaximo: number;
  primeiraColeta: string;
  ultimaColeta: string;
};

function segundaFeiraDaSemana(dataIso: string): string {
  const data = new Date(`${dataIso}T12:00:00Z`);
  const deslocamento = (data.getUTCDay() + 6) % 7; // segunda = 0
  data.setUTCDate(data.getUTCDate() - deslocamento);
  return data.toISOString().slice(0, 10);
}

/**
 * Agrega por UF + município (nome ANP) + produto + unidade + semana.
 * Comparar municípios só faz sentido dentro do mesmo grupo produto/unidade/
 * semana — é a mesma regra de `saoComparaveis` na camada local do cliente.
 */
export function agregarAnpPorMunicipio(linhas: AnpPrecoLinha[]): AnpPrecoMunicipio[] {
  const grupos = new Map<string, AnpPrecoLinha[]>();
  for (const linha of linhas) {
    const chave = [linha.uf, linha.municipioNomeAnp.toUpperCase(), linha.produto, linha.unidade, segundaFeiraDaSemana(linha.dataColeta)].join("|");
    const grupo = grupos.get(chave);
    if (grupo) grupo.push(linha);
    else grupos.set(chave, [linha]);
  }
  return [...grupos.values()]
    .map((grupo) => {
      const precos = grupo.map((linha) => linha.valorVenda);
      const datas = grupo.map((linha) => linha.dataColeta).sort();
      return {
        uf: grupo[0].uf,
        municipioNomeAnp: grupo[0].municipioNomeAnp,
        produto: grupo[0].produto,
        unidade: grupo[0].unidade,
        semanaInicio: segundaFeiraDaSemana(grupo[0].dataColeta),
        coletas: grupo.length,
        precoMedio: precos.reduce((soma, preco) => soma + preco, 0) / precos.length,
        precoMinimo: Math.min(...precos),
        precoMaximo: Math.max(...precos),
        primeiraColeta: datas[0],
        ultimaColeta: datas[datas.length - 1],
      };
    })
    .sort((a, b) => a.uf.localeCompare(b.uf) || a.municipioNomeAnp.localeCompare(b.municipioNomeAnp) || a.produto.localeCompare(b.produto) || a.semanaInicio.localeCompare(b.semanaInicio));
}
