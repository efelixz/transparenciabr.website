/**
 * Bootstrap de admin: sem isto, produção nova nasce sem nenhum admin
 * (blog, filas e 2FA admin sem dono). A promoção é controlada só pela
 * variável de ambiente ADMIN_EMAILS (lista separada por vírgula),
 * definida por Jefferson direto no Coolify — nunca por campo do
 * cliente (o cadastro é .strict() e recusa role=admin).
 *
 * Regras:
 * - E-mail exato da lista (normalizado: trim + minúsculas) vira admin
 *   no cadastro ou no próximo login bem-sucedido.
 * - Sem a variável (ou vazia), ninguém vira admin.
 * - Tirar um e-mail da lista NÃO rebaixa quem já é admin: rebaixar é
 *   ação deliberada no banco, para não trancar o dono fora por engano
 *   de digitação na variável.
 * - Log só com o id do usuário, sem e-mail nem outro dado sensível.
 */

export function parseAdminEmails(raw: string | undefined): Set<string> {
  return new Set(
    (raw || "")
      .split(",")
      .map((value) => value.trim().toLowerCase())
      .filter(Boolean),
  );
}

export function isAdminEmail(
  email: string,
  raw: string | undefined = process.env.ADMIN_EMAILS,
): boolean {
  const normalized = email.trim().toLowerCase();
  if (!normalized) return false;
  return parseAdminEmails(raw).has(normalized);
}

/** Papel inicial no cadastro, decidido só pelo servidor. */
export function initialRoleForEmail(
  email: string,
  raw: string | undefined = process.env.ADMIN_EMAILS,
): "admin" | "user" {
  return isAdminEmail(email, raw) ? "admin" : "user";
}

type Queryable = {
  query: (sql: string, params?: unknown[]) => Promise<{ rows: unknown[] }>;
};

/**
 * Promove no login quem já tinha conta antes de entrar na lista.
 * Idempotente: quem já é admin não gera escrita nem log.
 * Retorna true se o papel final é admin.
 */
export async function promoteIfAdminEmail(
  db: Queryable,
  user: { id: string | number; email: string; role: string },
  raw: string | undefined = process.env.ADMIN_EMAILS,
): Promise<boolean> {
  if (user.role === "admin") return true;
  if (!isAdminEmail(user.email, raw)) return false;
  const { rows } = await db.query(
    "UPDATE users SET role = 'admin', updated_at = now() WHERE id = $1 AND role <> 'admin' RETURNING id",
    [user.id],
  );
  if (rows.length > 0) {
    console.log(`[auth] usuário ${user.id} promovido a admin via ADMIN_EMAILS`);
  }
  return true;
}
