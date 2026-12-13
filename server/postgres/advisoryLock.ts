/**
 * Trava de execução única entre processos (advisory lock do Postgres).
 * Agendadores em memória (blog, ANP) só se protegem dentro do próprio
 * processo; com web+worker ou dois workers, a mesma coleta rodaria em
 * dobro. Quem não pega a trava pula a rodada — a próxima janela cobre
 * (blog deduplica por hash; ANP reimporta a janela de 4 semanas).
 * O auto-sync já tem a própria trava com a mesma técnica.
 */
import { getPgPool } from "./client";

export type LockClient = {
  query: (sql: string, params?: unknown[]) => Promise<{ rows: Array<Record<string, unknown>> }>;
  release: () => void;
};

export async function withAdvisoryLock<T>(
  key: string,
  fn: () => Promise<T>,
  connect: () => Promise<LockClient> = () =>
    getPgPool().connect() as Promise<LockClient>,
): Promise<{ ran: true; value: T } | { ran: false }> {
  const client = await connect();
  let locked = false;
  try {
    const result = await client.query(
      "SELECT pg_try_advisory_lock(hashtext($1)) AS locked",
      [key],
    );
    locked = Boolean(result.rows[0]?.locked);
    if (!locked) return { ran: false };
    return { ran: true, value: await fn() };
  } finally {
    if (locked) {
      await client
        .query("SELECT pg_advisory_unlock(hashtext($1))", [key])
        .catch(() => undefined);
    }
    client.release();
  }
}
