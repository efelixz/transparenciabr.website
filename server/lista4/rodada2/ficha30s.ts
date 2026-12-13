/**
 * Item 6 — Ficha em 30 segundos.
 *
 * Resumo do perfil com o essencial (cargo atual, partido/UF, mandato) e os
 * indicadores que o chamador declara esperar — cada campo só aparece como
 * dado se vier com fonte oficial válida; o resto aparece como LACUNA
 * VISÍVEL, lado a lado com o que existe. Indicador sem fonte (ou com fonte
 * inválida) não é exibido nem como zero: vira lacuna nomeada.
 */
import { fonteOficialValida, lacuna, problemasDaFonte, textoLimpo,
         type FonteOficial, type Lacuna } from "./fonte";

export type CampoComFonte<T> = { valor: T; fonte: FonteOficial } | null | undefined;

export type IndicadorEsperado = { chave: string; rotulo: string };
export type IndicadorEntrada = {
  chave: string;
  rotulo?: string;
  valor: number | string | null;
  unidade?: string;
  /** Período a que o indicador se refere, como declarado pela fonte. */
  periodo?: string;
  fonte?: FonteOficial;
};

export type EntradaFicha30s = {
  politicoId: string;
  nome?: CampoComFonte<string>;
  cargoAtual?: CampoComFonte<string>;
  partido?: CampoComFonte<string>;
  uf?: CampoComFonte<string>;
  mandatoInicio?: CampoComFonte<string>;
  mandatoFim?: CampoComFonte<string>;
  /** Indicadores que a ficha promete mostrar; ausente aqui = lacuna visível. */
  indicadoresEsperados?: IndicadorEsperado[];
  indicadores?: IndicadorEntrada[];
};

export type CampoFicha =
  | { chave: string; rotulo: string; status: "disponivel"; valor: string; fonte: FonteOficial }
  | { chave: string; rotulo: string; status: "lacuna"; lacuna: Lacuna };

export type IndicadorFicha =
  | { chave: string; rotulo: string; status: "disponivel"; valor: number | string;
      unidade?: string; periodo?: string; fonte: FonteOficial }
  | { chave: string; rotulo: string; status: "lacuna"; lacuna: Lacuna };

export type ResultadoFicha30s = {
  status: "completa" | "parcial" | "sem-dado";
  politicoId: string;
  /** Essencial e lacunas lado a lado: nada some da ficha por estar ausente. */
  campos: CampoFicha[];
  indicadores: IndicadorFicha[];
  disponiveis: string[];
  lacunas: { chave: string; rotulo: string; motivo: string }[];
  /** Cobertura da própria ficha (contagem nossa, fórmula declarada). */
  cobertura: { disponiveis: number; total: number; percentual: number | null; formula: string };
  aviso: string;
};

const CAMPOS: { chave: keyof EntradaFicha30s; rotulo: string }[] = [
  { chave: "nome", rotulo: "Nome" },
  { chave: "cargoAtual", rotulo: "Cargo atual" },
  { chave: "partido", rotulo: "Partido" },
  { chave: "uf", rotulo: "UF" },
  { chave: "mandatoInicio", rotulo: "Início do mandato" },
  { chave: "mandatoFim", rotulo: "Fim do mandato" },
];

function campoFicha(entrada: EntradaFicha30s, chave: keyof EntradaFicha30s, rotulo: string): CampoFicha {
  const bruto = entrada[chave] as CampoComFonte<string>;
  const valor = textoLimpo(bruto?.valor);
  if (!bruto || !valor)
    return { chave, rotulo, status: "lacuna",
             lacuna: lacuna(`${rotulo} não consta em fonte oficial carregada para este perfil.`) };
  if (!fonteOficialValida(bruto.fonte))
    return { chave, rotulo, status: "lacuna",
             lacuna: lacuna(`${rotulo} não exibido: fonte inválida (${problemasDaFonte(bruto.fonte).join("; ")}). Sem fonte oficial identificada, não afirmamos.`) };
  return { chave, rotulo, status: "disponivel", valor, fonte: bruto.fonte };
}

export function montarFicha30s(entrada: EntradaFicha30s): ResultadoFicha30s {
  const campos = CAMPOS.map((c) => campoFicha(entrada, c.chave, c.rotulo));

  const esperados = entrada.indicadoresEsperados ?? [];
  const porChave = new Map((entrada.indicadores ?? []).map((i) => [i.chave, i]));
  // Indicador entregue sem estar na lista de esperados também entra (com o
  // mesmo rigor de fonte); esperado sem entrega vira lacuna.
  const chaves = [...esperados.map((e) => e.chave),
                  ...(entrada.indicadores ?? []).map((i) => i.chave).filter((c) => !esperados.some((e) => e.chave === c))];

  const indicadores: IndicadorFicha[] = [...new Set(chaves)].map((chave) => {
    const rotulo = esperados.find((e) => e.chave === chave)?.rotulo
      ?? textoLimpo(porChave.get(chave)?.rotulo) ?? chave;
    const ind = porChave.get(chave);
    if (!ind || ind.valor === null || ind.valor === undefined ||
        (typeof ind.valor === "number" && !Number.isFinite(ind.valor)) ||
        (typeof ind.valor === "string" && !textoLimpo(ind.valor)))
      return { chave, rotulo, status: "lacuna",
               lacuna: lacuna(`Indicador "${rotulo}" sem valor em fonte oficial carregada — lacuna, não zero.`) };
    if (!fonteOficialValida(ind.fonte))
      return { chave, rotulo, status: "lacuna",
               lacuna: lacuna(`Indicador "${rotulo}" não exibido: sem fonte oficial identificada (${problemasDaFonte(ind.fonte).join("; ")}).`) };
    return { chave, rotulo, status: "disponivel", valor: ind.valor,
             unidade: textoLimpo(ind.unidade) ?? undefined,
             periodo: textoLimpo(ind.periodo) ?? undefined, fonte: ind.fonte };
  });

  const todos = [...campos, ...indicadores];
  const disponiveis = todos.filter((t) => t.status === "disponivel").map((t) => t.chave);
  const lacunas = todos.filter((t): t is Extract<typeof t, { status: "lacuna" }> => t.status === "lacuna")
    .map((t) => ({ chave: t.chave, rotulo: t.rotulo, motivo: t.lacuna.motivo }));
  const total = todos.length;

  return {
    status: disponiveis.length === 0 ? "sem-dado" : lacunas.length === 0 ? "completa" : "parcial",
    politicoId: entrada.politicoId,
    campos, indicadores, disponiveis, lacunas,
    cobertura: {
      disponiveis: disponiveis.length, total,
      percentual: total > 0 ? Math.round((disponiveis.length / total) * 1000) / 10 : null,
      formula: "percentual = campos+indicadores com fonte oficial válida ÷ total de campos+indicadores esperados × 100 (cobertura da ficha, não nota do político)",
    },
    aviso: "Resumo de leitura rápida: só entra o que tem fonte oficial identificada (órgão, URL e data de coleta). O que falta aparece como lacuna ao lado — ausência de dado não é zero nem avaliação negativa.",
  };
}
