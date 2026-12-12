/**
 * Item 17 — Card de compartilhamento "como votou" (SVG exportável, local).
 *
 * - Geração 100% local e determinística: nenhuma chamada de rede, nenhuma foto
 *   externa embutida (evita hotlink e direito de imagem).
 * - Sem dado inventado: político, matéria, voto, data e fonte são obrigatórios;
 *   faltando qualquer um, a função recusa gerar (retorna os campos faltantes)
 *   em vez de preencher com texto genérico que pareça fato.
 * - Todo texto passa por escape XML; URLs de fonte só http(s).
 * - O rodapé sempre traz fonte + data do voto + aviso de conferência, para o
 *   card continuar verificável quando circular fora do site.
 */

export interface VoteCardInput {
  politicianName: string;
  /** Cargo/partido/UF como constam na fonte, ex.: "Deputada federal · PT/SP". */
  politicianDetail?: string;
  /** Identificação da matéria, ex.: "PL 1234/2025". */
  matterLabel: string;
  /** Ementa/resumo fiel da fonte (opcional; nunca resumir por conta própria aqui). */
  matterSummary?: string;
  /** Voto como registrado pela fonte: "Sim", "Não", "Abstenção", "Ausente"... */
  vote: string;
  /** Data da votação ISO (yyyy-mm-dd). */
  voteDate: string;
  sourceName: string;
  sourceUrl?: string;
  /** URL pública da ficha no site, quando existir. */
  profileUrl?: string;
}

export type VoteCardResult =
  | { ok: true; svg: string; fileName: string; altText: string }
  | { ok: false; missing: string[] };

export function escapeXml(value: string): string {
  return value
    .replace(/&/g, "&amp;")
    .replace(/</g, "&lt;")
    .replace(/>/g, "&gt;")
    .replace(/"/g, "&quot;")
    .replace(/'/g, "&apos;");
}

function safeHttpUrl(value: string | undefined): string | null {
  if (!value) return null;
  try {
    const url = new URL(value.trim());
    return url.protocol === "https:" || url.protocol === "http:" ? url.toString() : null;
  } catch {
    return null;
  }
}

/** Quebra texto em linhas por largura aproximada de caracteres (sem cortar palavra). */
export function wrapText(text: string, maxChars: number, maxLines: number): string[] {
  const words = text.replace(/\s+/g, " ").trim().split(" ").filter(Boolean);
  const lines: string[] = [];
  let current = "";
  for (const word of words) {
    const candidate = current ? `${current} ${word}` : word;
    if (candidate.length <= maxChars) {
      current = candidate;
    } else {
      if (current) lines.push(current);
      current = word.length > maxChars ? `${word.slice(0, maxChars - 1)}…` : word;
      if (lines.length === maxLines) break;
    }
  }
  if (current && lines.length < maxLines) lines.push(current);
  if (lines.length === maxLines) {
    const joined = lines.join(" ");
    if (joined.length < text.replace(/\s+/g, " ").trim().length && !lines[maxLines - 1].endsWith("…")) {
      lines[maxLines - 1] = `${lines[maxLines - 1].replace(/…?$/, "")}…`;
    }
  }
  return lines;
}

const VOTE_STYLE: Record<string, { bg: string; fg: string }> = {
  sim: { bg: "#14532d", fg: "#bbf7d0" },
  não: { bg: "#7f1d1d", fg: "#fecaca" },
  nao: { bg: "#7f1d1d", fg: "#fecaca" },
  abstenção: { bg: "#713f12", fg: "#fde68a" },
  abstencao: { bg: "#713f12", fg: "#fde68a" },
};
const VOTE_STYLE_DEFAULT = { bg: "#1e293b", fg: "#e2e8f0" };

export function voteCardMissingFields(input: Partial<VoteCardInput>): string[] {
  const missing: string[] = [];
  if (!input.politicianName?.trim()) missing.push("politicianName");
  if (!input.matterLabel?.trim()) missing.push("matterLabel");
  if (!input.vote?.trim()) missing.push("vote");
  if (!/^\d{4}-\d{2}-\d{2}$/.test(input.voteDate?.trim() ?? "")) missing.push("voteDate");
  if (!input.sourceName?.trim()) missing.push("sourceName");
  return missing;
}

function slugify(value: string): string {
  return value
    .normalize("NFD")
    .replace(/[̀-ͯ]/g, "")
    .toLowerCase()
    .replace(/[^a-z0-9]+/g, "-")
    .replace(/^-+|-+$/g, "")
    .slice(0, 60);
}

/** Card 1200×630 (proporção de compartilhamento), texto grande e contraste AA. */
export function buildVoteCardSvg(input: VoteCardInput): VoteCardResult {
  const missing = voteCardMissingFields(input);
  if (missing.length > 0) return { ok: false, missing };

  const name = input.politicianName.trim();
  const detail = input.politicianDetail?.trim();
  const matter = input.matterLabel.trim();
  const vote = input.vote.trim();
  const dateLabel = new Intl.DateTimeFormat("pt-BR", {
    day: "numeric",
    month: "long",
    year: "numeric",
    timeZone: "UTC",
  }).format(new Date(`${input.voteDate.trim()}T00:00:00Z`));
  const sourceUrl = safeHttpUrl(input.sourceUrl);
  const profileUrl = safeHttpUrl(input.profileUrl);
  const style = VOTE_STYLE[vote.toLowerCase()] ?? VOTE_STYLE_DEFAULT;

  const nameLines = wrapText(name, 26, 2);
  const matterLines = wrapText(matter, 34, 2);
  const summaryLines = input.matterSummary ? wrapText(input.matterSummary, 58, 3) : [];
  const altText =
    `${name}${detail ? ` (${detail})` : ""} votou "${vote}" em ${matter}, ` +
    `em ${dateLabel}. Fonte: ${input.sourceName.trim()}.`;

  const text = (
    x: number,
    y: number,
    size: number,
    fill: string,
    content: string,
    weight = 400,
    anchor = "start",
  ) =>
    `<text x="${x}" y="${y}" font-family="Arial, Helvetica, sans-serif" font-size="${size}" font-weight="${weight}" fill="${fill}" text-anchor="${anchor}">${escapeXml(content)}</text>`;

  let y = 150;
  const nameSvg = nameLines.map((line) => text(72, (y += 62), 56, "#f8fafc", line, 700)).join("");
  const detailSvg = detail ? text(72, (y += 42), 30, "#cbd5e1", detail) : "";
  y += 56;
  const matterSvg = matterLines.map((line) => text(72, (y += 48), 42, "#fbbf24", line, 700)).join("");
  const summarySvg = summaryLines.map((line) => text(72, (y += 36), 27, "#e2e8f0", line)).join("");

  const footerSource = `Fonte: ${input.sourceName.trim()}${sourceUrl ? ` · ${sourceUrl}` : ""}`;
  const footerLines = wrapText(footerSource, 92, 2);
  const footerSvg = footerLines
    .map((line, i) => text(72, 548 + i * 30, 23, "#cbd5e1", line))
    .join("");

  const svg = [
    `<svg xmlns="http://www.w3.org/2000/svg" width="1200" height="630" viewBox="0 0 1200 630" role="img" aria-label="${escapeXml(altText)}">`,
    `<title>${escapeXml(altText)}</title>`,
    `<rect width="1200" height="630" fill="#0b1026"/>`,
    `<rect width="1200" height="10" fill="#fbbf24"/>`,
    text(72, 84, 28, "#fbbf24", "COMO VOTOU · TransparênciaBR", 700),
    nameSvg,
    detailSvg,
    matterSvg,
    summarySvg,
    `<rect x="72" y="452" width="420" height="64" rx="32" fill="${style.bg}"/>`,
    text(282, 496, 34, style.fg, `Voto: ${vote}`, 700, "middle"),
    text(1128, 496, 28, "#e2e8f0", dateLabel, 400, "end"),
    footerSvg,
    text(
      72,
      612,
      21,
      "#94a3b8",
      profileUrl
        ? `Confira na ficha: ${profileUrl}`
        : "Confira o registro completo na fonte oficial antes de compartilhar.",
    ),
    `</svg>`,
  ].join("");

  return {
    ok: true,
    svg,
    fileName: `como-votou-${slugify(name)}-${slugify(matter)}-${input.voteDate.trim()}.svg`,
    altText,
  };
}
