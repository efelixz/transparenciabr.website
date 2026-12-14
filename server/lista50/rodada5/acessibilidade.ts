/**
 * Lista 50, Rodada 5, item 47 — Acessibilidade: leitor de tela e foco.
 *
 * Estende a auditoria executável da Lista 4
 * (server/lista4/rodada4/acessibilidade.ts: contraste, alt, rótulo,
 * landmarks, escala de fonte) com as regras de ORDEM DE FOCO e
 * navegação por leitor de tela que faltavam:
 * - tabindex positivo (quebra a ordem natural de tabulação);
 * - elemento focável dentro de aria-hidden (foco invisível p/ leitor);
 * - skip-link cujo alvo (#main-content etc.) não existe na página;
 * - salto de nível de título (h1 → h3) que desorienta a navegação
 *   por títulos do leitor de tela;
 * - <label htmlFor> apontando para id inexistente no arquivo.
 *
 * LIMITE DECLARADO: isto é auditoria estática de código. Não é teste
 * com leitor de tela real (NVDA/JAWS/VoiceOver/TalkBack), não é
 * navegação só por teclado na página montada e não é conformidade
 * WCAG. Sem esse teste, conformidade não pode ser prometida.
 */
import {
  auditarContraste,
  auditarEscalaFonte,
  auditarFonte,
  resumirAchados,
  type AchadoA11y,
} from "../../lista4/rodada4/acessibilidade";

export { auditarContraste, auditarEscalaFonte, auditarFonte, resumirAchados };
export type { AchadoA11y };

export const LIMITE_LEITOR_TELA =
  "Auditoria estática de código: não substitui teste com leitor de tela real (NVDA/VoiceOver/TalkBack), navegação só por teclado nas páginas montadas nem teste com pessoas. Conformidade WCAG não é prometida sem esse teste.";

function contar(texto: string, padrao: RegExp): number {
  return (texto.match(padrao) ?? []).length;
}

/** Regras de foco/leitor de tela sobre o fonte de uma página/componente. */
export function auditarFocoELeitor(arquivo: string, conteudo: string): AchadoA11y[] {
  const achados: AchadoA11y[] = [];
  const add = (
    regra: string,
    severidade: AchadoA11y["severidade"],
    detalhe: string,
    ocorrencias: number,
  ) => {
    if (ocorrencias > 0) achados.push({ arquivo, regra, severidade, detalhe, ocorrencias });
  };

  // tabindex positivo: força ordem artificial e quebra a tabulação natural.
  add(
    "tabindex-positivo",
    "alta",
    "tabIndex/tabindex > 0 quebra a ordem natural de foco (usar 0 ou -1)",
    contar(conteudo, /\btab[Ii]ndex=(?:\{?\s*[1-9]\d*\s*\}?|"[1-9]\d*")/g),
  );

  // Focável dentro de aria-hidden: leitor de tela não anuncia, teclado alcança.
  const blocosAriaHidden =
    conteudo.match(/<(\w+)[^>]*aria-hidden=(?:\{true\}|"true")[^>]*>[\s\S]{0,600}?<\/\1>/g) ?? [];
  add(
    "focavel-em-aria-hidden",
    "alta",
    "elemento focável (a/button/input/select/textarea) dentro de aria-hidden",
    blocosAriaHidden.filter((b) => /<(a|button|input|select|textarea)\b/.test(b)).length,
  );

  // Skip-link sem alvo no mesmo arquivo (página): href="#x" sem id="x".
  if (/pages\//.test(arquivo)) {
    const alvos = [...conteudo.matchAll(/href="#([\w-]+)"/g)].map((m) => m[1]);
    const semAlvo = alvos.filter(
      (id) => !new RegExp(`\\bid=(?:"${id}"|\\{"${id}"\\})`).test(conteudo),
    );
    add(
      "skip-link-sem-alvo",
      "media",
      `âncora interna sem id correspondente no arquivo: ${[...new Set(semAlvo)].join(", ")}`,
      semAlvo.length,
    );
  }

  // Salto de nível de título na ordem do arquivo (h1→h3, h2→h4...).
  const niveis = [...conteudo.matchAll(/<h([1-6])[\s>]/g)].map((m) => Number(m[1]));
  let saltos = 0;
  for (let i = 1; i < niveis.length; i += 1) {
    if (niveis[i] > niveis[i - 1] + 1) saltos += 1;
  }
  add(
    "salto-nivel-titulo",
    "media",
    "salto de nível de título (ex.: h1→h3) desorienta navegação por títulos do leitor de tela",
    saltos,
  );

  // label htmlFor apontando para id que não existe no arquivo.
  const rotulos = [...conteudo.matchAll(/htmlFor="([\w-]+)"/g)].map((m) => m[1]);
  const rotulosOrfaos = rotulos.filter(
    (id) => !new RegExp(`\\bid=(?:"${id}"|\\{"${id}"\\})`).test(conteudo),
  );
  add(
    "label-sem-campo",
    "media",
    `label htmlFor sem campo com o id no arquivo: ${[...new Set(rotulosOrfaos)].join(", ")} (confirmar: campo pode vir de componente filho)`,
    rotulosOrfaos.length,
  );

  return achados;
}

/** Auditoria completa de um arquivo: Lista 4 + foco/leitor desta rodada. */
export function auditarArquivoCompleto(arquivo: string, conteudo: string): AchadoA11y[] {
  return [...auditarFonte(arquivo, conteudo), ...auditarFocoELeitor(arquivo, conteudo)];
}
