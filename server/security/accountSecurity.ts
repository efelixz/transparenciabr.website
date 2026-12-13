/**
 * Verificação de e-mail e exclusão de conta (LGPD).
 *
 * Verificação: token de 256 bits, guardado só como SHA-256, validade
 * de 24 h, uso único; emitir um novo invalida os anteriores. O envio
 * depende de SMTP configurado (dispatch/channels); sem provedor,
 * nenhum e-mail sai e a exigência de verificação fica desligada
 * (REQUIRE_EMAIL_VERIFICATION) — lacuna nomeada no checklist, nunca
 * fingida como ativa.
 *
 * Exclusão: apaga a linha do usuário e tudo que aponta para ele
 * (sessões, tokens, comentários, reações, progresso, alertas).
 * Retenção: este sistema não guarda pagamento nem documento fiscal
 * do usuário, então nada é retido por obrigação legal conhecida;
 * restam apenas cópias em backup até a rotação (pendente de destino
 * externo cifrado) e registros operacionais sem dado pessoal
 * (system_logs/import_reports) e destinatário mascarado de dossiê
 * (dossier_dispatches.recipient_masked, sem vínculo com a conta).
 */
import { createHash, randomBytes } from "node:crypto";

export interface Queryable {
  query: (sql: string, params?: unknown[]) => Promise<{ rows: any[]; rowCount?: number | null }>;
}

export const EMAIL_VERIFICATION_TTL_HOURS = 24;

export function hashAccountToken(token: string): string {
  return createHash("sha256").update(token).digest("hex");
}

/** Emite token novo (invalida anteriores) e devolve o valor em claro, só para o e-mail. */
export async function issueEmailVerificationToken(
  db: Queryable,
  userId: string | number,
): Promise<string> {
  const token = randomBytes(32).toString("hex");
  await db.query("DELETE FROM email_verification_tokens WHERE user_id = $1", [userId]);
  await db.query(
    `INSERT INTO email_verification_tokens (token_hash, user_id, expires_at)
     VALUES ($1, $2, now() + ($3 || ' hours')::interval)`,
    [hashAccountToken(token), userId, String(EMAIL_VERIFICATION_TTL_HOURS)],
  );
  return token;
}

/**
 * Apaga todos os dados pessoais ligados à conta. Quem chama abre a
 * transação e trava a linha do usuário (FOR UPDATE) antes; qualquer
 * falha aqui deve dar rollback — exclusão pela metade não existe.
 */
export async function deleteAccountData(
  client: Queryable,
  user: { id: string | number; email: string },
): Promise<void> {
  const id = user.id;
  const email = user.email.toLowerCase();
  // Sessões primeiro: nenhuma requisição concorrente continua logada.
  await client.query("DELETE FROM user_sessions WHERE user_id = $1", [id]);
  await client.query("DELETE FROM password_reset_tokens WHERE user_id = $1", [id]);
  await client.query("DELETE FROM email_verification_tokens WHERE user_id = $1", [id]);
  await client.query("DELETE FROM user_recovery_codes WHERE user_id = $1", [id]);
  await client.query("DELETE FROM comments WHERE user_id = $1", [id]);
  await client.query("DELETE FROM reactions WHERE user_id = $1", [id]);
  // Progresso guarda user_id como texto, sem FK.
  await client.query("DELETE FROM scandal_learning_progress WHERE user_id = $1", [String(id)]);
  // Alertas antigos são chaveados por e-mail, sem FK para users.
  await client.query("DELETE FROM user_alerts WHERE lower(user_email) = $1", [email]);
  await client.query("DELETE FROM alert_subscriptions WHERE lower(user_email) = $1", [email]);
  // Tabelas de alertas internos (rodada 3) podem não existir nesta base:
  // apaga só se existirem, sem quebrar a transação onde não foram criadas.
  const rodada3 = await client.query(
    "SELECT to_regclass('public.rodada3_outbox_notificacoes') AS outbox, to_regclass('public.rodada3_assinaturas_alerta') AS assinaturas",
  );
  if (rodada3.rows[0]?.outbox) {
    await client.query("DELETE FROM rodada3_outbox_notificacoes WHERE usuario_id = $1", [String(id)]);
  }
  if (rodada3.rows[0]?.assinaturas) {
    await client.query("DELETE FROM rodada3_assinaturas_alerta WHERE usuario_id = $1", [String(id)]);
  }
  await client.query("DELETE FROM users WHERE id = $1", [id]);
}
