/**
 * Item 18 — Correção cidadã com prova (modelo + fila de revisão).
 *
 * Garantias por construção:
 * - NUNCA publica direto: toda submissão nasce `pendente` e só muda por
 *   decisão de revisor registrada na trilha (`decideCorrection`).
 * - Prova é obrigatória: link http(s) de fonte/documento ou descrição da
 *   prova com referência verificável; sem prova, rejeita na validação.
 * - Anti-spam básico: honeypot, tempo mínimo de preenchimento, rate-limit
 *   por chave (IP hasheado pelo chamador — nunca guardar IP puro aqui) e
 *   limites de tamanho. Não substitui captcha/WAF em produção.
 * - Trilha append-only: cada transição registra ator, data e motivo.
 * - Persistência é injetada (`CorrectionStore`); este módulo não conhece
 *   banco nem segredos. O coordenador liga ao Postgres na integração.
 */

export type CorrectionStatus =
  | "pendente"
  | "em_revisao"
  | "aceita"
  | "rejeitada"
  | "precisa_mais_prova";

export interface CorrectionSubmission {
  /** URL/caminho da página do site onde está o dado contestado. */
  pageUrl: string;
  /** Qual informação está errada/incompleta. */
  fieldDescription: string;
  /** Qual seria a informação correta, segundo quem pede. */
  proposedValue: string;
  /** Link público da prova (fonte oficial/documento). */
  evidenceUrl: string;
  evidenceDescription?: string;
  /** Quem pede é a pessoa citada ou a representa? */
  relationship: "pessoa_citada" | "representante" | "cidadao" | "outro";
  contactEmail?: string;
  /** Honeypot: campo invisível no formulário; humano deixa vazio. */
  website?: string;
  /** Epoch ms de quando o formulário foi exibido (tempo mínimo anti-bot). */
  formRenderedAt?: number;
}

export interface CorrectionTrailEntry {
  at: string;
  actor: "sistema" | "revisor";
  action: string;
  detail?: string;
}

export interface CorrectionRequest extends Omit<CorrectionSubmission, "website" | "formRenderedAt"> {
  id: string;
  status: CorrectionStatus;
  createdAt: string;
  updatedAt: string;
  trail: CorrectionTrailEntry[];
}

export interface CorrectionStore {
  insert(request: CorrectionRequest): Promise<void>;
  get(id: string): Promise<CorrectionRequest | null>;
  update(request: CorrectionRequest): Promise<void>;
  listByStatus(status: CorrectionStatus, limit: number): Promise<CorrectionRequest[]>;
}

/** Store em memória para testes/dev. Produção: implementar sobre Postgres. */
export class InMemoryCorrectionStore implements CorrectionStore {
  private items = new Map<string, CorrectionRequest>();
  async insert(request: CorrectionRequest) {
    this.items.set(request.id, structuredClone(request));
  }
  async get(id: string) {
    const found = this.items.get(id);
    return found ? structuredClone(found) : null;
  }
  async update(request: CorrectionRequest) {
    this.items.set(request.id, structuredClone(request));
  }
  async listByStatus(status: CorrectionStatus, limit: number) {
    return [...this.items.values()]
      .filter((item) => item.status === status)
      .sort((a, b) => a.createdAt.localeCompare(b.createdAt))
      .slice(0, limit)
      .map((item) => structuredClone(item));
  }
}

export interface RateLimiter {
  /** Retorna true se a ação é permitida agora (e a registra). */
  allow(key: string, nowMs: number): boolean;
}

/** Janela deslizante simples em memória. Produção multi-instância: Redis. */
export class SlidingWindowRateLimiter implements RateLimiter {
  private hits = new Map<string, number[]>();
  constructor(
    private readonly maxHits = 5,
    private readonly windowMs = 60 * 60 * 1000,
  ) {}
  allow(key: string, nowMs: number): boolean {
    const recent = (this.hits.get(key) ?? []).filter((t) => nowMs - t < this.windowMs);
    if (recent.length >= this.maxHits) {
      this.hits.set(key, recent);
      return false;
    }
    recent.push(nowMs);
    this.hits.set(key, recent);
    return true;
  }
}

const LIMITS = { pageUrl: 500, fieldDescription: 500, proposedValue: 2000, evidenceUrl: 1000, evidenceDescription: 1000 };
export const MIN_FILL_MS = 3000;

export type ValidationResult =
  | { ok: true }
  | { ok: false; errors: Record<string, string>; spam?: boolean };

function isHttpUrl(value: unknown): boolean {
  if (typeof value !== "string" || /[\u0000-\u0020\u007f\\]/.test(value)) return false;
  try {
    const url = new URL(value);
    return (url.protocol === "https:" || url.protocol === "http:") && !url.username && !url.password;
  } catch {
    return false;
  }
}

const isText = (value: unknown): value is string => typeof value === "string";

export function validateCorrection(input: CorrectionSubmission, nowMs = Date.now()): ValidationResult {
  // Honeypot preenchido = bot. Resposta genérica para não ensinar o bot.
  if (!input || typeof input !== "object") return { ok: false, errors: { form: "Envio inválido." } };
  if (isText(input.website) && input.website.trim()) return { ok: false, errors: { form: "Não foi possível enviar." }, spam: true };
  if (input.formRenderedAt && nowMs - input.formRenderedAt < MIN_FILL_MS) {
    return { ok: false, errors: { form: "Envio rápido demais. Revise e tente de novo." }, spam: true };
  }
  const errors: Record<string, string> = {};
  // Caminho interno simples: "//host" e "/\host" são URL externa disfarçada.
  const internalPage = isText(input.pageUrl) && /^\/(?![/\\])[^\s\\]*$/.test(input.pageUrl.trim());
  if (!isText(input.pageUrl) || !input.pageUrl.trim() || input.pageUrl.length > LIMITS.pageUrl || !(isHttpUrl(input.pageUrl) || internalPage)) {
    errors.pageUrl = "Informe o link da página do TransparênciaBR onde está o dado.";
  }
  if (!isText(input.fieldDescription) || !input.fieldDescription.trim() || input.fieldDescription.length > LIMITS.fieldDescription) {
    errors.fieldDescription = "Descreva qual informação está incorreta ou incompleta.";
  }
  if (!isText(input.proposedValue) || !input.proposedValue.trim() || input.proposedValue.length > LIMITS.proposedValue) {
    errors.proposedValue = "Informe qual seria a informação correta.";
  }
  if (!isText(input.evidenceUrl) || !input.evidenceUrl.trim() || input.evidenceUrl.length > LIMITS.evidenceUrl || !isHttpUrl(input.evidenceUrl)) {
    errors.evidenceUrl = "Anexe o link público da prova (fonte oficial ou documento). Sem prova, não entra na fila.";
  }
  if (input.evidenceDescription !== undefined && (!isText(input.evidenceDescription) || input.evidenceDescription.length > LIMITS.evidenceDescription)) {
    errors.evidenceDescription = "Descrição da prova longa demais.";
  }
  if (!["pessoa_citada", "representante", "cidadao", "outro"].includes(input.relationship)) {
    errors.relationship = "Informe sua relação com o registro.";
  }
  if (input.contactEmail !== undefined && (!isText(input.contactEmail) || input.contactEmail.length > 254 || !/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(input.contactEmail.trim()))) {
    errors.contactEmail = "E-mail de contato inválido.";
  }
  return Object.keys(errors).length ? { ok: false, errors } : { ok: true };
}

let sequence = 0;
export function newCorrectionId(now = new Date()): string {
  sequence += 1;
  return `corr-${now.toISOString().slice(0, 10).replace(/-/g, "")}-${sequence.toString(36)}${Math.random().toString(36).slice(2, 8)}`;
}

export async function submitCorrection(
  store: CorrectionStore,
  limiter: RateLimiter,
  rateLimitKey: string,
  input: CorrectionSubmission,
  nowMs = Date.now(),
): Promise<{ ok: true; request: CorrectionRequest } | { ok: false; errors: Record<string, string>; spam?: boolean; rateLimited?: boolean }> {
  const validation = validateCorrection(input, nowMs);
  if (!validation.ok) return validation;
  if (!limiter.allow(rateLimitKey, nowMs)) {
    return { ok: false, errors: { form: "Muitos pedidos em pouco tempo. Tente mais tarde." }, rateLimited: true };
  }
  const now = new Date(nowMs).toISOString();
  // Whitelist explícita: campo extra do JSON (status, trail, __proto__...)
  // nunca entra no registro guardado.
  const clean: Omit<CorrectionSubmission, "website" | "formRenderedAt"> = {
    pageUrl: input.pageUrl,
    fieldDescription: input.fieldDescription,
    proposedValue: input.proposedValue,
    evidenceUrl: input.evidenceUrl,
    relationship: input.relationship,
    ...(input.evidenceDescription !== undefined ? { evidenceDescription: input.evidenceDescription } : {}),
    ...(input.contactEmail !== undefined ? { contactEmail: input.contactEmail } : {}),
  };
  const request: CorrectionRequest = {
    ...clean,
    id: newCorrectionId(new Date(nowMs)),
    status: "pendente",
    createdAt: now,
    updatedAt: now,
    trail: [{ at: now, actor: "sistema", action: "recebida", detail: "Entrou na fila de revisão. Nada foi publicado." }],
  };
  await store.insert(request);
  return { ok: true, request };
}

const TRANSITIONS: Record<CorrectionStatus, CorrectionStatus[]> = {
  pendente: ["em_revisao", "rejeitada", "precisa_mais_prova"],
  em_revisao: ["aceita", "rejeitada", "precisa_mais_prova"],
  precisa_mais_prova: ["em_revisao", "rejeitada"],
  aceita: [],
  rejeitada: [],
};

export async function decideCorrection(
  store: CorrectionStore,
  id: string,
  decision: CorrectionStatus,
  reviewerNote: string,
  nowMs = Date.now(),
): Promise<{ ok: true; request: CorrectionRequest } | { ok: false; error: string }> {
  const request = await store.get(id);
  if (!request) return { ok: false, error: "Pedido não encontrado." };
  if (typeof reviewerNote !== "string" || !reviewerNote.trim() || reviewerNote.length > 2000) return { ok: false, error: "Decisão exige justificativa registrada na trilha." };
  if (!TRANSITIONS[request.status].includes(decision)) {
    return { ok: false, error: `Transição inválida: ${request.status} → ${decision}.` };
  }
  const now = new Date(nowMs).toISOString();
  request.status = decision;
  request.updatedAt = now;
  request.trail.push({
    at: now,
    actor: "revisor",
    action: decision,
    detail:
      decision === "aceita"
        ? `${reviewerNote.trim()} (aceitar não publica sozinho: a correção do dado é ato separado, com fonte.)`
        : reviewerNote.trim(),
  });
  await store.update(request);
  return { ok: true, request };
}
