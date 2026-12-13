import nodemailer from "nodemailer";
import { readJsonCapped } from "../security/safeUrl";

/**
 * Canais de envio do dossiê. Nada é enviado sem configuração explícita no ambiente.
 * Sem credenciais, cada canal devolve "nao_configurado" e não tenta conexão.
 */

export type DispatchStatus = "enviado" | "nao_configurado" | "falhou";
export interface DispatchResult {
  status: DispatchStatus;
  detail: string;
}

export function maskEmail(email: string): string {
  const [local, domain = ""] = email.split("@");
  return `${local.slice(0, 1)}***@${domain}`;
}

export function maskPhone(phone: string): string {
  return `${phone.slice(0, 3)} ** *****-${phone.slice(-2)}`;
}

export function isValidEmail(value: string) {
  return value.length <= 254 && /^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(value);
}

export function isValidE164(value: string) {
  return /^\+[1-9]\d{7,14}$/.test(value);
}

export function emailConfigured(env: NodeJS.ProcessEnv = process.env) {
  return Boolean(env.SMTP_HOST && env.SMTP_FROM);
}

export function whatsappConfigured(env: NodeJS.ProcessEnv = process.env) {
  return Boolean(env.WHATSAPP_TOKEN && env.WHATSAPP_PHONE_NUMBER_ID);
}

export async function sendDossierEmail(params: { to: string; subject: string; text: string; pdf: Buffer; filename: string }, env: NodeJS.ProcessEnv = process.env): Promise<DispatchResult> {
  if (!emailConfigured(env)) return { status: "nao_configurado", detail: "SMTP não configurado (SMTP_HOST e SMTP_FROM)." };
  try {
    const port = Number(env.SMTP_PORT || 587);
    const transport = nodemailer.createTransport({
      host: env.SMTP_HOST,
      port,
      secure: port === 465,
      auth: env.SMTP_USER ? { user: env.SMTP_USER, pass: env.SMTP_PASS } : undefined,
    });
    await transport.sendMail({
      from: env.SMTP_FROM,
      to: params.to,
      subject: params.subject,
      text: params.text,
      attachments: [{ filename: params.filename, content: params.pdf, contentType: "application/pdf" }],
    });
    return { status: "enviado", detail: "E-mail enviado com o PDF em anexo." };
  } catch {
    return { status: "falhou", detail: "Falha ao enviar e-mail. Verifique as credenciais SMTP." };
  }
}

export async function sendPasswordResetEmail(
  params: { to: string; resetUrl: string; expiresMinutes: number },
  env: NodeJS.ProcessEnv = process.env,
): Promise<DispatchResult> {
  if (!emailConfigured(env)) {
    return { status: "nao_configurado", detail: "SMTP não configurado (SMTP_HOST e SMTP_FROM)." };
  }
  try {
    const port = Number(env.SMTP_PORT || 587);
    const transport = nodemailer.createTransport({
      host: env.SMTP_HOST,
      port,
      secure: port === 465,
      auth: env.SMTP_USER ? { user: env.SMTP_USER, pass: env.SMTP_PASS } : undefined,
    });
    await transport.sendMail({
      from: env.SMTP_FROM,
      to: params.to,
      subject: "TransparênciaBR — Redefinição de senha",
      text: [
        "Recebemos uma solicitação para redefinir a senha da sua conta no TransparênciaBR.",
        "",
        `Acesse o link abaixo (válido por ${params.expiresMinutes} minutos):`,
        params.resetUrl,
        "",
        "Se você não fez esta solicitação, ignore este e-mail.",
      ].join("\n"),
    });
    return { status: "enviado", detail: "E-mail de recuperação enviado." };
  } catch {
    return { status: "falhou", detail: "Falha ao enviar e-mail de recuperação." };
  }
}

export async function sendEmailVerificationEmail(
  params: { to: string; verifyUrl: string; expiresHours: number },
  env: NodeJS.ProcessEnv = process.env,
): Promise<DispatchResult> {
  if (!emailConfigured(env)) {
    return { status: "nao_configurado", detail: "SMTP não configurado (SMTP_HOST e SMTP_FROM)." };
  }
  try {
    const port = Number(env.SMTP_PORT || 587);
    const transport = nodemailer.createTransport({
      host: env.SMTP_HOST,
      port,
      secure: port === 465,
      auth: env.SMTP_USER ? { user: env.SMTP_USER, pass: env.SMTP_PASS } : undefined,
    });
    await transport.sendMail({
      from: env.SMTP_FROM,
      to: params.to,
      subject: "TransparênciaBR — Confirme seu e-mail",
      text: [
        "Recebemos um cadastro com este e-mail no TransparênciaBR.",
        "",
        `Confirme o endereço pelo link abaixo (válido por ${params.expiresHours} horas):`,
        params.verifyUrl,
        "",
        "Se você não fez este cadastro, ignore este e-mail; nenhuma conta será ativada sem a confirmação quando a verificação estiver exigida.",
      ].join("\n"),
    });
    return { status: "enviado", detail: "E-mail de verificação enviado." };
  } catch {
    return { status: "falhou", detail: "Falha ao enviar e-mail de verificação." };
  }
}

/**
 * WhatsApp Cloud API (Meta). Mensagens de documento fora da janela de 24 horas
 * exigem modelo aprovado; este envio não cria modelos e falha se a Meta recusar.
 */
export async function sendDossierWhatsapp(params: { to: string; caption: string; pdf: Buffer; filename: string }, env: NodeJS.ProcessEnv = process.env): Promise<DispatchResult> {
  if (!whatsappConfigured(env)) return { status: "nao_configurado", detail: "WhatsApp não configurado (WHATSAPP_TOKEN e WHATSAPP_PHONE_NUMBER_ID)." };
  const base = `https://graph.facebook.com/${env.WHATSAPP_API_VERSION || "v21.0"}/${env.WHATSAPP_PHONE_NUMBER_ID}`;
  const headers = { Authorization: `Bearer ${env.WHATSAPP_TOKEN}` };
  try {
    const form = new FormData();
    form.append("messaging_product", "whatsapp");
    form.append("type", "application/pdf");
    form.append("file", new Blob([new Uint8Array(params.pdf)], { type: "application/pdf" }), params.filename);
    const upload = await fetch(`${base}/media`, { method: "POST", headers, body: form, signal: AbortSignal.timeout(30_000), redirect: "manual" });
    if (!upload.ok) return { status: "falhou", detail: `Meta recusou o upload do PDF (HTTP ${upload.status}).` };
    const { id } = await readJsonCapped<{ id?: string }>(upload, 1024 * 1024);
    if (!id) return { status: "falhou", detail: "Meta não devolveu o identificador do arquivo." };

    const message = await fetch(`${base}/messages`, {
      method: "POST",
      headers: { ...headers, "Content-Type": "application/json" },
      body: JSON.stringify({ messaging_product: "whatsapp", to: params.to.replace(/^\+/, ""), type: "document", document: { id, filename: params.filename, caption: params.caption } }),
      signal: AbortSignal.timeout(30_000),
      redirect: "manual",
    });
    await message.body?.cancel().catch(() => undefined);
    if (!message.ok) return { status: "falhou", detail: `Meta recusou a mensagem (HTTP ${message.status}). Fora da janela de 24 horas, é preciso modelo aprovado.` };
    return { status: "enviado", detail: "Documento enviado pelo WhatsApp." };
  } catch {
    return { status: "falhou", detail: "Falha de rede ao falar com a API do WhatsApp." };
  }
}
