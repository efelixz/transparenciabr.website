/**
 * Lista 5, item 19 — logs estruturados prontos para o Coolify.
 *
 * Uma linha JSON por evento em stdout (o Coolify coleta stdout/stderr do
 * container; nada de arquivo de log para rotacionar). Cada requisição HTTP
 * ganha um request-id (header `x-request-id` válido do cliente/proxy é
 * reaproveitado; senão geramos um UUID) devolvido no header da resposta,
 * para correlacionar o log com o relato de quem chamou.
 *
 * Sem dado pessoal: não registramos IP, cookie, Authorization, corpo da
 * requisição nem query string (pode conter busca/nome). Campos sensíveis
 * conhecidos são redigidos recursivamente e URLs com credencial embutida
 * (postgres://user:senha@host, redis://:senha@host) são mascaradas mesmo
 * quando aparecem dentro de uma string qualquer, ex.: mensagem de erro.
 */
import { randomUUID } from "node:crypto";
import type { Request, RequestHandler } from "express";

export type LogLevel = "debug" | "info" | "warn" | "error";

const LEVEL_ORDER: Record<LogLevel, number> = { debug: 10, info: 20, warn: 30, error: 40 };

const SENSITIVE_KEY =
  /(pass(word)?|secret|token|authorization|cookie|api[-_]?key|credential|cpf|session|private[-_]?key|database[-_]?url|redis[-_]?url|connection[-_]?string)/i;

/** Mascara credencial embutida em URL dentro de qualquer string. */
export function maskCredentialUrls(text: string): string {
  return text.replace(
    /([a-z][a-z0-9+.-]*:\/\/)(?:[^/@\s:]*:[^/@\s]*|[^/@\s:]+)@/gi,
    "$1***@",
  );
}

const MAX_DEPTH = 6;
const MAX_STRING = 500;

/** Redige campos sensíveis e mascara URLs com credencial, recursivamente. */
export function redact(value: unknown, depth = 0): unknown {
  if (typeof value === "string") {
    const masked = maskCredentialUrls(value);
    return masked.length > MAX_STRING ? `${masked.slice(0, MAX_STRING)}…` : masked;
  }
  if (value === null || typeof value !== "object") return value;
  if (depth >= MAX_DEPTH) return "[profundidade máxima]";
  if (Array.isArray(value)) return value.slice(0, 50).map((item) => redact(item, depth + 1));
  if (value instanceof Error) {
    // Nunca a mensagem crua: ela pode conter host/URL de provedor.
    return { name: value.name, code: (value as { code?: unknown }).code ?? null };
  }
  const out: Record<string, unknown> = {};
  for (const [key, entry] of Object.entries(value as Record<string, unknown>)) {
    out[key] = SENSITIVE_KEY.test(key) ? "[redigido]" : redact(entry, depth + 1);
  }
  return out;
}

export type Logger = {
  debug: (event: string, fields?: Record<string, unknown>) => void;
  info: (event: string, fields?: Record<string, unknown>) => void;
  warn: (event: string, fields?: Record<string, unknown>) => void;
  error: (event: string, fields?: Record<string, unknown>) => void;
  child: (fields: Record<string, unknown>) => Logger;
};

export function resolveLogLevel(env: NodeJS.ProcessEnv = process.env): LogLevel {
  const raw = (env.LOG_LEVEL || "").toLowerCase();
  return raw in LEVEL_ORDER ? (raw as LogLevel) : "info";
}

export function createLogger(options: {
  service?: string;
  level?: LogLevel;
  sink?: (line: string) => void;
  base?: Record<string, unknown>;
  now?: () => Date;
} = {}): Logger {
  const service = options.service ?? "api";
  const minLevel = LEVEL_ORDER[options.level ?? resolveLogLevel()];
  const sink = options.sink ?? ((line: string) => process.stdout.write(`${line}\n`));
  const now = options.now ?? (() => new Date());
  const base = options.base ?? {};

  const write = (level: LogLevel, event: string, fields?: Record<string, unknown>) => {
    if (LEVEL_ORDER[level] < minLevel) return;
    const entry = redact({
      ts: now().toISOString(),
      level,
      service,
      event,
      ...base,
      ...(fields ?? {}),
    }) as Record<string, unknown>;
    try {
      sink(JSON.stringify(entry));
    } catch {
      // Log nunca derruba a requisição.
    }
  };

  return {
    debug: (event, fields) => write("debug", event, fields),
    info: (event, fields) => write("info", event, fields),
    warn: (event, fields) => write("warn", event, fields),
    error: (event, fields) => write("error", event, fields),
    child: (fields) =>
      createLogger({ service, level: options.level, sink, now, base: { ...base, ...fields } }),
  };
}

export const log = createLogger();

declare global {
  // eslint-disable-next-line @typescript-eslint/no-namespace
  namespace Express {
    interface Request {
      requestId?: string;
      log?: Logger;
    }
  }
}

const VALID_REQUEST_ID = /^[A-Za-z0-9._-]{8,128}$/;

export function resolveRequestId(headerValue: unknown): string {
  const candidate = Array.isArray(headerValue) ? headerValue[0] : headerValue;
  return typeof candidate === "string" && VALID_REQUEST_ID.test(candidate)
    ? candidate
    : randomUUID();
}

/**
 * Middleware: atribui request-id, expõe `req.log` filho e registra uma
 * linha `http_request` ao fim da resposta (método, caminho sem query,
 * status, duração). Health/ping são ruído de orquestrador: só logam em
 * debug, salvo quando respondem erro.
 */
export function requestLogger(logger: Logger = log): RequestHandler {
  return (req: Request, res, next) => {
    const requestId = resolveRequestId(req.headers["x-request-id"]);
    req.requestId = requestId;
    req.log = logger.child({ requestId });
    res.setHeader("x-request-id", requestId);
    const startedAt = process.hrtime.bigint();
    res.on("finish", () => {
      const durationMs = Number(process.hrtime.bigint() - startedAt) / 1e6;
      const path = (req.originalUrl || req.url || "").split("?")[0];
      const noisyProbe = path === "/api/health" || path === "/api/ping";
      const fields = {
        method: req.method,
        path,
        status: res.statusCode,
        durationMs: Math.round(durationMs * 10) / 10,
      };
      if (res.statusCode >= 500) req.log?.error("http_request", fields);
      else if (res.statusCode >= 400) req.log?.warn("http_request", fields);
      else if (noisyProbe) req.log?.debug("http_request", fields);
      else req.log?.info("http_request", fields);
    });
    next();
  };
}
