/**
 * Lista 4, Rodada 4, item 16 — Modo comparação de cidades.
 *
 * Mesma régua ou nada: indicador, definição e unidade divergentes RECUSAM a
 * comparação. Período divergente não recusa a exibição lado a lado, mas marca
 * "não-comparável" e suprime qualquer diferença calculada. Lacuna é visível e
 * nunca vira zero. Nenhum campo declara vencedora, ranking ou "melhor" —
 * quem interpreta é o cidadão, com a fonte de cada linha ao lado.
 */
import { problemasDaFonte, type FonteOficial } from "../../rodada3/fonte";

export type ValorCidade = {
  ibge: string;
  municipio: string;
  uf: string;
  indicadorId: string;
  /** Definição metodológica declarada pela fonte (ex.: "despesa liquidada per capita"). */
  definicao: string;
  unidade: string;
  /** Período de referência declarado pela fonte (ex.: "2025" ou "2025-01/2025-12"). */
  periodo: string;
  /** null = lacuna na fonte. Nunca preencher com zero. */
  valor: number | null;
  fonte: FonteOficial;
};

export type LinhaComparacao = {
  ibge: string;
  municipio: string;
  uf: string;
  periodo: string;
  valor: number | null;
  /** Preenchida quando valor é null ou a fonte não sustenta o número. */
  lacuna: string | null;
  fonte: FonteOficial | null;
};

export type ResultadoComparacao =
  | { status: "recusada"; motivos: string[] }
  | {
      status: "comparavel" | "nao-comparavel";
      indicadorId: string;
      definicao: string;
      unidade: string;
      motivosNaoComparavel: string[];
      linhas: LinhaComparacao[];
      /**
       * Diferença absoluta entre o maior e o menor valor presente, SOMENTE
       * quando comparável e há ≥2 valores. É aritmética rotulada, não
       * veredito: não diz quem é melhor nem pior.
       */
      amplitude: number | null;
      aviso: string;
    };

const AVISO =
  "Comparação descritiva com a mesma régua declarada pela fonte. Não há vencedora: " +
  "valor maior ou menor não significa, por si só, melhor ou pior gestão.";

function normalizar(texto: string): string {
  return texto.trim().toLowerCase().replace(/\s+/g, " ");
}

export function compararCidades(valores: ValorCidade[]): ResultadoComparacao {
  if (!Array.isArray(valores) || valores.length < 2) {
    return { status: "recusada", motivos: ["comparação exige pelo menos duas cidades"] };
  }
  const motivos: string[] = [];
  const primeiro = valores[0];
  for (const v of valores.slice(1)) {
    if (v.indicadorId !== primeiro.indicadorId) {
      motivos.push(`indicador divergente: "${primeiro.indicadorId}" × "${v.indicadorId}"`);
    }
    if (normalizar(v.definicao) !== normalizar(primeiro.definicao)) {
      motivos.push(`definição divergente entre ${primeiro.municipio} e ${v.municipio}`);
    }
    if (normalizar(v.unidade) !== normalizar(primeiro.unidade)) {
      motivos.push(`unidade divergente: "${primeiro.unidade}" × "${v.unidade}"`);
    }
  }
  const ibges = new Set(valores.map((v) => v.ibge));
  if (ibges.size !== valores.length) motivos.push("mesma cidade repetida na comparação");
  if (motivos.length > 0) return { status: "recusada", motivos };

  const periodos = new Set(valores.map((v) => normalizar(v.periodo)));
  const motivosNaoComparavel: string[] = [];
  if (periodos.size > 1) {
    motivosNaoComparavel.push(
      `períodos divergentes (${[...periodos].join(" × ")}): valores exibidos lado a lado, sem diferença calculada`,
    );
  }

  const linhas: LinhaComparacao[] = valores.map((v) => {
    const problemas = problemasDaFonte(v.fonte);
    if (problemas.length > 0) {
      // Fato só com fonte oficial identificada: sem ela, o número não aparece.
      return {
        ibge: v.ibge, municipio: v.municipio, uf: v.uf, periodo: v.periodo,
        valor: null, lacuna: `fonte não sustenta o valor (${problemas.join("; ")})`, fonte: null,
      };
    }
    if (v.valor === null || !Number.isFinite(v.valor)) {
      return {
        ibge: v.ibge, municipio: v.municipio, uf: v.uf, periodo: v.periodo,
        valor: null, lacuna: "sem dado na fonte para este período (lacuna não é zero)", fonte: v.fonte,
      };
    }
    return {
      ibge: v.ibge, municipio: v.municipio, uf: v.uf, periodo: v.periodo,
      valor: v.valor, lacuna: null, fonte: v.fonte,
    };
  });

  const presentes = linhas.map((l) => l.valor).filter((v): v is number => v !== null);
  const comparavel = motivosNaoComparavel.length === 0;
  return {
    status: comparavel ? "comparavel" : "nao-comparavel",
    indicadorId: primeiro.indicadorId,
    definicao: primeiro.definicao,
    unidade: primeiro.unidade,
    motivosNaoComparavel,
    linhas,
    amplitude:
      comparavel && presentes.length >= 2
        ? Math.max(...presentes) - Math.min(...presentes)
        : null,
    aviso: AVISO,
  };
}
