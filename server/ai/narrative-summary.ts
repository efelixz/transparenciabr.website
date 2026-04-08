export interface NarrativeEvent {
  eventType: string;
  summary: string;
  courtName?: string | null;
  status?: string | null;
}

export interface PoliticianNarrativeContext {
  fullName: string;
  officeTitle: string;
  partySigla: string;
  stateSigla: string;
  biography?: string | null;
  processCount: number;
  contractCount: number;
  events: NarrativeEvent[];
}

export interface SummaryValidationResult {
  isValid: boolean;
  normalizedText: string;
  qualityScore: number;
  reasons: string[];
  checks: {
    minWords: boolean;
    maxWords: boolean;
    mentionsIdentity: boolean;
    mentionsProcessesWhenAvailable: boolean;
    mentionsContractsWhenAvailable: boolean;
    neutralTone: boolean;
  };
}

const SENSATIONALIST_TERMS = [
  "criminoso",
  "bandido",
  "ladrao",
  "ladrão",
  "culpado",
  "vergonha",
  "corrupto",
  "mafioso",
  "escroque",
  "quadrilha",
];

const SUMMARY_MIN_WORDS = 45;
const SUMMARY_MAX_WORDS = 140;

function normalizeWhitespace(value: string): string {
  return value.replace(/\s+/g, " ").trim();
}

function stripMarkdown(value: string): string {
  return value
    .replace(/```[\s\S]*?```/g, " ")
    .replace(/[*_#>`]/g, " ")
    .replace(/\[(.*?)\]\((.*?)\)/g, "$1")
    .trim();
}

function countWords(value: string): number {
  if (!value.trim()) return 0;
  return value.trim().split(/\s+/).length;
}

function includesAny(value: string, tokens: string[]): boolean {
  const normalized = value.toLowerCase();
  return tokens.some((token) => normalized.includes(token));
}

export function extractJsonObject(raw: string): Record<string, unknown> | null {
  const trimmed = raw.trim();
  const candidates: string[] = [trimmed];
  const start = trimmed.indexOf("{");
  const end = trimmed.lastIndexOf("}");
  if (start >= 0 && end > start) {
    candidates.push(trimmed.slice(start, end + 1));
  }

  for (const candidate of candidates) {
    try {
      const parsed = JSON.parse(candidate);
      if (parsed && typeof parsed === "object" && !Array.isArray(parsed)) {
        return parsed as Record<string, unknown>;
      }
    } catch {
      // Ignore and keep trying other candidates.
    }
  }

  return null;
}

export function buildPoliticianSummaryPrompt(ctx: PoliticianNarrativeContext): string {
  const eventLines = ctx.events.length
    ? ctx.events
        .slice(0, 10)
        .map(
          (event, idx) =>
            `${idx + 1}. [${event.eventType}] ${event.summary} (${event.courtName || "Fonte oficial"}; status: ${event.status || "nao informado"})`,
        )
        .join("\n")
    : "Nenhum registro de integridade localizado ate o momento.";

  return [
    "Voce e um assistente de transparencia politica com foco em dados publicos brasileiros.",
    "Responda APENAS com JSON valido no formato:",
    '{"summary":"texto de 45 a 140 palavras, neutro e factual"}',
    "Nao use markdown. Nao inclua chaves extras.",
    "",
    "Dados do politico:",
    `- Nome: ${ctx.fullName}`,
    `- Cargo: ${ctx.officeTitle}`,
    `- Partido/UF: ${ctx.partySigla}-${ctx.stateSigla}`,
    `- Biografia: ${ctx.biography || "Nao informada"}`,
    `- Total de processos: ${ctx.processCount}`,
    `- Total de contratos relacionados: ${ctx.contractCount}`,
    "",
    "Registros (DataJud/PNCP):",
    eventLines,
    "",
    "Regras:",
    "1) Tom jornalistico, tecnico e imparcial.",
    "2) Nao conclua culpa, nao use termos acusatorios.",
    "3) Se houver processos, cite explicitamente a quantidade.",
    "4) Se houver contratos, cite explicitamente a existencia.",
    "5) Se nao houver registros, foque na atuacao e contexto publico.",
  ].join("\n");
}

export function buildConnectionsPrompt(fullName: string, partySigla: string, events: NarrativeEvent[]): string {
  const eventLines = events.length
    ? events
        .slice(0, 15)
        .map(
          (event, idx) =>
            `${idx + 1}. [${event.eventType}] ${event.summary} (${event.courtName || "Fonte oficial"})`,
        )
        .join("\n")
    : "Sem eventos para analise.";

  return [
    `Analise conexoes para ${fullName} (${partySigla}).`,
    "Responda APENAS com JSON valido no formato:",
    '{"report":"2 frases curtas e objetivas"}',
    "Sem markdown, sem texto extra.",
    "",
    "Eventos:",
    eventLines,
    "",
    "Criticos:",
    "1) Identifique padroes de recorrencia institucional quando houver.",
    "2) Nao atribua culpa. Nao use linguagem sensacionalista.",
    "3) Se nao houver padrao, informe ausencia de vinculos relevantes.",
  ].join("\n");
}

export function validateNarrativeSummary(rawSummary: string, ctx: PoliticianNarrativeContext): SummaryValidationResult {
  const normalizedText = normalizeWhitespace(stripMarkdown(rawSummary));
  const words = countWords(normalizedText);
  const lower = normalizedText.toLowerCase();
  const firstName = normalizeWhitespace(ctx.fullName).split(" ")[0]?.toLowerCase() || "";
  const mentionsIdentity = firstName ? lower.includes(firstName) : true;
  const mentionsProcessesWhenAvailable =
    ctx.processCount <= 0 || includesAny(lower, ["process", String(ctx.processCount)]);
  const mentionsContractsWhenAvailable =
    ctx.contractCount <= 0 || includesAny(lower, ["contrat", String(ctx.contractCount)]);
  const neutralTone = !includesAny(lower, SENSATIONALIST_TERMS);

  const checks = {
    minWords: words >= SUMMARY_MIN_WORDS,
    maxWords: words <= SUMMARY_MAX_WORDS,
    mentionsIdentity,
    mentionsProcessesWhenAvailable,
    mentionsContractsWhenAvailable,
    neutralTone,
  };

  const reasons: string[] = [];
  if (!checks.minWords) reasons.push(`Resumo curto demais (${words} palavras).`);
  if (!checks.maxWords) reasons.push(`Resumo longo demais (${words} palavras).`);
  if (!checks.mentionsIdentity) reasons.push("Resumo nao menciona identidade basica do politico.");
  if (!checks.mentionsProcessesWhenAvailable) reasons.push("Resumo nao menciona processos apesar de haver registros.");
  if (!checks.mentionsContractsWhenAvailable) reasons.push("Resumo nao menciona contratos apesar de haver registros.");
  if (!checks.neutralTone) reasons.push("Resumo contem termos de baixa neutralidade.");

  const passedChecks = Object.values(checks).filter(Boolean).length;
  const qualityScore = Math.round((passedChecks / Object.keys(checks).length) * 100);

  return {
    isValid: reasons.length === 0,
    normalizedText,
    qualityScore,
    reasons,
    checks,
  };
}

export function validateConnectionsReport(rawReport: string): { isValid: boolean; normalizedText: string; reasons: string[] } {
  const normalizedText = normalizeWhitespace(stripMarkdown(rawReport));
  const sentenceCount = normalizedText
    .split(/[.!?]+/)
    .map((s) => s.trim())
    .filter(Boolean).length;

  const reasons: string[] = [];
  if (!normalizedText) reasons.push("Relatorio vazio.");
  if (sentenceCount < 1 || sentenceCount > 3) reasons.push("Relatorio deve ter entre 1 e 3 frases.");
  if (includesAny(normalizedText.toLowerCase(), SENSATIONALIST_TERMS)) {
    reasons.push("Relatorio contem termos nao neutros.");
  }

  return {
    isValid: reasons.length === 0,
    normalizedText,
    reasons,
  };
}

export function buildFallbackPoliticianSummary(ctx: PoliticianNarrativeContext): string {
  const processSentence =
    ctx.processCount > 0
      ? `${ctx.fullName} possui ${ctx.processCount} registro(s) de processo(s) nas bases oficiais consultadas.`
      : `${ctx.fullName} nao apresenta processos registrados nas bases oficiais consultadas ate o momento.`;
  const contractSentence =
    ctx.contractCount > 0
      ? `Tambem ha ${ctx.contractCount} registro(s) de contrato(s) associados, usados para contexto de integridade.`
      : "Nao foram identificados contratos associados nos recortes consultados.";
  const bioSentence = ctx.biography
    ? `No campo politico, atua como ${ctx.officeTitle} por ${ctx.partySigla}-${ctx.stateSigla}, com biografia publica disponivel.`
    : `No campo politico, atua como ${ctx.officeTitle} por ${ctx.partySigla}-${ctx.stateSigla}.`;
  const closing =
    "Esta sintese e descritiva e deve ser lida junto aos documentos primarios para interpretacao completa.";

  return [processSentence, contractSentence, bioSentence, closing].join(" ");
}

export function buildFallbackConnectionsReport(fullName: string, events: NarrativeEvent[]): string {
  if (!events.length) {
    return `Nao foram identificados vinculos recorrentes relevantes para ${fullName} com base nos eventos atualmente disponiveis.`;
  }

  const typeCounts = events.reduce<Record<string, number>>((acc, event) => {
    const key = (event.eventType || "OUTROS").toUpperCase();
    acc[key] = (acc[key] || 0) + 1;
    return acc;
  }, {});

  const topType = Object.entries(typeCounts).sort((a, b) => b[1] - a[1])[0];
  if (!topType) {
    return `Foram observados eventos diversos para ${fullName}, sem padrao dominante claro.`;
  }

  return `Os registros indicam maior concentracao em eventos do tipo ${topType[0]} (${topType[1]} ocorrencia(s)). Ate o momento, o conjunto nao permite inferir vinculo irregular sem analise documental adicional.`;
}

export function estimateTokenCount(text: string): number {
  return Math.max(1, Math.ceil(text.length / 4));
}

export function estimateCostUsd(inputTokens: number, outputTokens: number): number {
  const inputPerMillion = Number(process.env.AI_INPUT_COST_USD_PER_1M || 0.2);
  const outputPerMillion = Number(process.env.AI_OUTPUT_COST_USD_PER_1M || 0.6);
  const inputCost = (inputTokens / 1_000_000) * inputPerMillion;
  const outputCost = (outputTokens / 1_000_000) * outputPerMillion;
  return Number((inputCost + outputCost).toFixed(6));
}