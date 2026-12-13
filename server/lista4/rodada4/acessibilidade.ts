/**
 * Lista 4, Rodada 4, item 19 — Auditoria estática de acessibilidade.
 *
 * Executável e repetível: analisa o código-fonte das páginas principais
 * (contraste dos tokens, foco visível, landmarks/rótulos, escala de fonte)
 * e devolve achados com severidade. Isto NÃO é conformidade WCAG: sem
 * teste com leitor de tela real e com pessoas, conformidade total não pode
 * ser prometida — essa lacuna é nomeada no relatório (docs/LISTA4_RODADA4.md).
 */

export type Severidade = "alta" | "media" | "baixa";
export type AchadoA11y = {
  arquivo: string;
  regra: string;
  severidade: Severidade;
  detalhe: string;
  ocorrencias: number;
};

// --- Contraste WCAG 2.x (mesma fórmula de client/lib/rodada4-a11y.ts) ---
type Rgb = { r: number; g: number; b: number };

export function hslTokenParaRgb(token: string): Rgb | null {
  const m = /^(\d+(?:\.\d+)?)\s+(\d+(?:\.\d+)?)%\s+(\d+(?:\.\d+)?)%$/.exec(token.trim());
  if (!m) return null;
  const h = Number(m[1]) / 360, s = Number(m[2]) / 100, l = Number(m[3]) / 100;
  const hue = (p: number, q: number, t: number) => {
    let tt = t;
    if (tt < 0) tt += 1;
    if (tt > 1) tt -= 1;
    if (tt < 1 / 6) return p + (q - p) * 6 * tt;
    if (tt < 1 / 2) return q;
    if (tt < 2 / 3) return p + (q - p) * (2 / 3 - tt) * 6;
    return p;
  };
  if (s === 0) { const v = Math.round(l * 255); return { r: v, g: v, b: v }; }
  const q = l < 0.5 ? l * (1 + s) : l + s - l * s;
  const p = 2 * l - q;
  return {
    r: Math.round(hue(p, q, h + 1 / 3) * 255),
    g: Math.round(hue(p, q, h) * 255),
    b: Math.round(hue(p, q, h - 1 / 3) * 255),
  };
}

function luminancia({ r, g, b }: Rgb): number {
  const canal = (c: number) => {
    const v = c / 255;
    return v <= 0.03928 ? v / 12.92 : Math.pow((v + 0.055) / 1.055, 2.4);
  };
  return 0.2126 * canal(r) + 0.7152 * canal(g) + 0.0722 * canal(b);
}

export function razaoContraste(frenteHsl: string, fundoHsl: string): number | null {
  const fg = hslTokenParaRgb(frenteHsl);
  const bg = hslTokenParaRgb(fundoHsl);
  if (!fg || !bg) return null;
  const [claro, escuro] = [luminancia(fg), luminancia(bg)].sort((a, b) => b - a);
  return (claro + 0.05) / (escuro + 0.05);
}

export function auditarContraste(
  pares: Array<{ nome: string; frente: string; fundo: string; textoGrande?: boolean }>,
): AchadoA11y[] {
  const achados: AchadoA11y[] = [];
  for (const par of pares) {
    const razao = razaoContraste(par.frente, par.fundo);
    const minimo = par.textoGrande ? 3 : 4.5;
    if (razao === null) {
      achados.push({ arquivo: "tokens", regra: "contraste-nao-medido", severidade: "media",
        detalhe: `${par.nome}: token não reconhecido, contraste não medido`, ocorrencias: 1 });
    } else if (razao < minimo) {
      achados.push({ arquivo: "tokens", regra: "contraste-insuficiente", severidade: "alta",
        detalhe: `${par.nome}: ${razao.toFixed(2)}:1 abaixo do mínimo AA de ${minimo}:1`, ocorrencias: 1 });
    }
  }
  return achados;
}

// --- Auditoria estática de fonte (TSX/HTML/CSS) ---
function contar(texto: string, padrao: RegExp): number {
  return (texto.match(padrao) ?? []).length;
}

export function auditarFonte(arquivo: string, conteudo: string): AchadoA11y[] {
  const achados: AchadoA11y[] = [];
  const add = (regra: string, severidade: Severidade, detalhe: string, ocorrencias: number) => {
    if (ocorrencias > 0) achados.push({ arquivo, regra, severidade, detalhe, ocorrencias });
  };

  // Imagem sem alt (alt="" decorativo é válido e não conta).
  const imgs = conteudo.match(/<img\b[^>]*>/g) ?? [];
  add("img-sem-alt", "alta", "<img> sem atributo alt", imgs.filter((t) => !/\balt\s*=/.test(t)).length);

  // outline-none sem substituto de foco na mesma classe.
  const semFoco = (conteudo.match(/className=(?:"[^"]*"|\{`[^`]*`\})/g) ?? []).filter(
    (c) => c.includes("outline-none") && !/focus(-visible)?:(ring|outline)/.test(c),
  ).length;
  add("foco-removido-sem-substituto", "alta",
    "outline-none sem focus:ring/outline na mesma classe (depende do :focus-visible global)", semFoco);

  // Clique em div/span sem papel de botão nem teclado.
  add("clique-sem-semantica", "alta", "<div>/<span> com onClick sem role/tabIndex",
    contar(conteudo, /<(div|span)\b[^>]*\bonClick=/g));

  // Input/select/textarea sem rótulo acessível visível no código.
  const campos = conteudo.match(/<(input|select|textarea)\b[^>]*>/g) ?? [];
  add("campo-sem-rotulo", "media", "campo sem aria-label/aria-labelledby/id associado visível",
    campos.filter((t) => !/aria-label|aria-labelledby|\bid=/.test(t)).length);

  // Landmark principal e título de página (só para páginas, não componentes).
  if (/pages\//.test(arquivo)) {
    if (!/<main[\s>]/.test(conteudo)) {
      add("sem-landmark-main", "media", "página sem <main> (landmark principal)", 1);
    }
    const h1 = contar(conteudo, /<h1[\s>]/g);
    if (h1 === 0) add("sem-h1", "media", "página sem <h1>", 1);
    if (h1 > 1) add("h1-multiplo", "baixa", `página com ${h1} <h1>`, h1);
  }

  // Texto muito pequeno como padrão de leitura.
  add("texto-xs", "baixa", "uso de text-xs (12px) — conferir se é só metadado, não leitura",
    contar(conteudo, /\btext-xs\b/g));

  // Alvo de toque pequeno declarado.
  add("alvo-pequeno", "baixa", "h-6/h-7/w-6/w-7 em elemento interativo pode ficar abaixo de 24px (WCAG 2.5.8)",
    contar(conteudo, /<(button|a)\b[^>]*className="[^"]*\b[hw]-[67]\b/g));

  return achados;
}

/** Escala de fonte: html{font-size:Npx} fixo ignora a preferência do navegador. */
export function auditarEscalaFonte(css: string): AchadoA11y[] {
  const achados: AchadoA11y[] = [];
  const fixo = /html\s*\{[^}]*font-size:\s*(\d+(?:\.\d+)?)px/.exec(css);
  if (fixo) {
    achados.push({ arquivo: "client/global.css", regra: "fonte-raiz-fixa-px", severidade: "media",
      detalhe: `html font-size fixo em ${fixo[1]}px sobrescreve a preferência do navegador; preferir %/rem`,
      ocorrencias: 1 });
  }
  if (!/:focus-visible/.test(css)) {
    achados.push({ arquivo: "client/global.css", regra: "sem-foco-global", severidade: "alta",
      detalhe: "sem regra :focus-visible global", ocorrencias: 1 });
  }
  return achados;
}

export function resumirAchados(achados: AchadoA11y[]): Record<Severidade, number> {
  const resumo: Record<Severidade, number> = { alta: 0, media: 0, baixa: 0 };
  for (const a of achados) resumo[a.severidade] += a.ocorrencias;
  return resumo;
}
