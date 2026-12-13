/**
 * Item 7 — Mudança de patrimônio entre mandatos (declaração ao TSE).
 *
 * Só com vínculo TSE VERIFICADO (identidade do perfil ligada à candidatura
 * por método documentado + fonte oficial). Sem vínculo verificado: lacuna
 * total, nenhuma variação, nunca estimar por nome parecido.
 *
 * Valores são os DECLARADOS pelo candidato ao TSE, nominais. Correção
 * monetária só com índice oficial injetado (nome + fator do período exato +
 * fonte); sem índice, a variação corrigida é null declarado — não aplicamos
 * inflação "de cabeça" nem constante solta no código.
 * Documento (CPF) nunca entra nem sai daqui: campos extras são descartados.
 */
import { arred2, fonteOficialValida, lacuna, problemasDaFonte, textoLimpo,
         type FonteOficial, type Lacuna } from "./fonte";

export type VinculoTse = {
  verificado: boolean;
  /** Como o vínculo foi estabelecido (ex.: "id de candidatura TSE conferido"). */
  metodo?: string;
  fonte?: FonteOficial;
} | null | undefined;

export type DeclaracaoPatrimonio = {
  anoEleicao: number;
  cargoPretendido?: string;
  /** Soma dos bens declarados ao TSE naquele ano, em R$ nominais. */
  totalDeclarado: number;
  quantidadeBens?: number;
  fonte?: FonteOficial;
};

export type IndiceCorrecao = {
  nome: string;
  /** Fator acumulado do período exato deAno→ateAno (ex.: 1,42). */
  fatorAcumulado: number;
  deAno: number;
  ateAno: number;
  fonte?: FonteOficial;
};

export type EntradaPatrimonio = {
  politicoId: string;
  vinculoTse?: VinculoTse;
  declaracoes?: DeclaracaoPatrimonio[];
  indiceCorrecao?: IndiceCorrecao;
};

export type VariacaoPatrimonio = {
  deAno: number; ateAno: number; anosIntervalo: number;
  totalDeclaradoInicial: number; totalDeclaradoFinal: number;
  /** Variação nominal declarada (final − inicial), R$ da época de cada declaração. */
  variacaoNominal: number;
  /** null quando a base é zero (percentual sobre zero não existe). */
  variacaoPercentualNominal: number | null;
  correcao: {
    indiceNome: string; fatorAcumulado: number;
    totalInicialCorrigido: number; variacaoCorrigida: number;
    variacaoPercentualCorrigida: number | null; fonte: FonteOficial; rotulo: string;
  } | null;
  correcaoMotivo: string | null;
};

export type ResultadoPatrimonio = {
  status: "ok" | "bloqueado-sem-vinculo-tse" | "sem-comparacao";
  politicoId: string;
  vinculo: { verificado: boolean; metodo: string | null; fonte: FonteOficial | null };
  declaracoes: { anoEleicao: number; cargoPretendido: string | null;
                 totalDeclarado: number; quantidadeBens: number | null; fonte: FonteOficial }[];
  variacoes: VariacaoPatrimonio[];
  lacuna: Lacuna | null;
  limitacoes: string[];
};

export const LIMITACOES_PATRIMONIO = [
  "Valores declarados pelo próprio candidato ao TSE no registro da candidatura — declaração, não auditoria: bens podem estar subavaliados, omitidos ou em nome de terceiros, e a ausência de um bem não prova que ele não exista.",
  "Variação nominal mistura valorização, compra/venda, herança, dívida paga e inflação do período; não é, por si só, prova de enriquecimento ilícito nem de regularidade.",
  "Sem índice oficial injetado para o período exato, não corrigimos pela inflação: comparar R$ de anos diferentes sem correção superestima o crescimento real.",
];

export function avaliarPatrimonio(entrada: EntradaPatrimonio): ResultadoPatrimonio {
  const v = entrada.vinculoTse;
  const vinculoOk = !!v?.verificado && fonteOficialValida(v.fonte);
  const base = {
    politicoId: entrada.politicoId,
    vinculo: {
      verificado: vinculoOk,
      metodo: textoLimpo(v?.metodo),
      fonte: fonteOficialValida(v?.fonte) ? v.fonte : null,
    },
    limitacoes: LIMITACOES_PATRIMONIO,
  };
  if (!vinculoOk) {
    const motivo = !v
      ? "Sem vínculo TSE registrado para este perfil: não ligamos declarações de patrimônio por nome parecido. Lacuna total — nenhuma variação é calculada nem estimada."
      : !v.verificado
        ? "Vínculo TSE ainda não verificado para este perfil: declarações não são exibidas nem comparadas até a verificação documentada. Lacuna total, sem estimativa."
        : `Vínculo TSE sem fonte oficial válida (${problemasDaFonte(v.fonte).join("; ")}): tratado como não verificado. Lacuna total, sem estimativa.`;
    return { ...base, status: "bloqueado-sem-vinculo-tse", declaracoes: [], variacoes: [],
             lacuna: lacuna(motivo, "indisponivel") };
  }

  // Declarações válidas: ano plausível, total finito ≥ 0, fonte oficial.
  // Mesmo ano com totais conflitantes: o ano inteiro sai (não escolhemos um).
  const porAno = new Map<number, DeclaracaoPatrimonio[]>();
  for (const d of entrada.declaracoes ?? []) {
    if (!Number.isInteger(d.anoEleicao) || d.anoEleicao < 1988 || d.anoEleicao > 2100) continue;
    if (!Number.isFinite(d.totalDeclarado) || d.totalDeclarado < 0) continue;
    if (!fonteOficialValida(d.fonte)) continue;
    porAno.set(d.anoEleicao, [...(porAno.get(d.anoEleicao) ?? []), d]);
  }
  const declaracoes = [...porAno.entries()]
    .filter(([, ds]) => new Set(ds.map((d) => arred2(d.totalDeclarado))).size === 1)
    .sort(([a], [b]) => a - b)
    .map(([, [d]]) => ({
      anoEleicao: d.anoEleicao,
      cargoPretendido: textoLimpo(d.cargoPretendido),
      totalDeclarado: arred2(d.totalDeclarado),
      quantidadeBens: Number.isInteger(d.quantidadeBens) && (d.quantidadeBens as number) >= 0
        ? (d.quantidadeBens as number) : null,
      fonte: d.fonte as FonteOficial,
    }));

  if (declaracoes.length < 2)
    return { ...base, status: "sem-comparacao", declaracoes, variacoes: [],
             lacuna: lacuna(declaracoes.length === 0
               ? "Vínculo TSE verificado, mas nenhuma declaração de bens com fonte oficial carregada: sem comparação possível (lacuna, não patrimônio zero)."
               : "Só uma declaração de bens com fonte oficial carregada: variação entre mandatos exige pelo menos duas eleições declaradas.") };

  const idx = entrada.indiceCorrecao;
  const idxOk = !!idx && !!textoLimpo(idx.nome) && Number.isFinite(idx.fatorAcumulado) &&
    idx.fatorAcumulado > 0 && fonteOficialValida(idx.fonte);

  const variacoes: VariacaoPatrimonio[] = [];
  for (let i = 1; i < declaracoes.length; i++) {
    const a = declaracoes[i - 1], b = declaracoes[i];
    const variacaoNominal = arred2(b.totalDeclarado - a.totalDeclarado);
    let correcao: VariacaoPatrimonio["correcao"] = null;
    let correcaoMotivo: string | null = null;
    if (idxOk && idx.deAno === a.anoEleicao && idx.ateAno === b.anoEleicao) {
      const corrigido = arred2(a.totalDeclarado * idx.fatorAcumulado);
      correcao = {
        indiceNome: textoLimpo(idx.nome) as string, fatorAcumulado: idx.fatorAcumulado,
        totalInicialCorrigido: corrigido,
        variacaoCorrigida: arred2(b.totalDeclarado - corrigido),
        variacaoPercentualCorrigida: corrigido > 0
          ? arred2(((b.totalDeclarado - corrigido) / corrigido) * 100) : null,
        fonte: idx.fonte as FonteOficial,
        rotulo: `Estimativa corrigida pelo índice oficial injetado (${textoLimpo(idx.nome)}, fator ${idx.fatorAcumulado} de ${idx.deAno} a ${idx.ateAno}): total inicial × fator. A declaração original continua nominal.`,
      };
    } else {
      correcaoMotivo = idx
        ? "Índice de correção não aplicado: ele precisa ter fonte oficial válida e cobrir exatamente este intervalo de anos; sem isso, só a variação nominal declarada é mostrada."
        : "Sem índice oficial injetado para este período: variação apenas nominal, sem correção pela inflação (não estimamos o índice).";
    }
    variacoes.push({
      deAno: a.anoEleicao, ateAno: b.anoEleicao, anosIntervalo: b.anoEleicao - a.anoEleicao,
      totalDeclaradoInicial: a.totalDeclarado, totalDeclaradoFinal: b.totalDeclarado,
      variacaoNominal,
      variacaoPercentualNominal: a.totalDeclarado > 0
        ? arred2((variacaoNominal / a.totalDeclarado) * 100) : null,
      correcao, correcaoMotivo,
    });
  }
  return { ...base, status: "ok", declaracoes, variacoes, lacuna: null };
}
