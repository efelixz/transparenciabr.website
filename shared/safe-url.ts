/**
 * URLs vindas de fonte externa, banco ou usuário nunca vão direto para
 * href/src: o React 18 ainda renderiza href="javascript:..." (só avisa no
 * console), então um link malicioso armazenado executaria no clique.
 * Só passam http(s) sem credenciais embutidas, caminho interno simples
 * (sem //host, sem barra invertida) e âncora local.
 */
export function safeHref(value: unknown): string | undefined {
  if (typeof value !== "string") return undefined;
  const text = value.trim();
  if (!text || /[\u0000-\u0020\u007f\\]/.test(text)) return undefined;
  if (text.startsWith("#")) return text;
  if (text.startsWith("/") && !text.startsWith("//")) return text;
  try {
    const url = new URL(text);
    if ((url.protocol === "http:" || url.protocol === "https:") && !url.username && !url.password) {
      return url.href;
    }
  } catch {
    return undefined;
  }
  return undefined;
}

/** Foto/avatar externo: só https sem credenciais (sem data:/javascript:/svg). */
export function safeImageSrc(value: unknown): string | undefined {
  if (typeof value !== "string") return undefined;
  const text = value.trim();
  if (!text || /[\u0000-\u0020\u007f\\]/.test(text)) return undefined;
  if (text.startsWith("/") && !text.startsWith("//")) return text;
  try {
    const url = new URL(text);
    if (url.protocol === "https:" && !url.username && !url.password) return url.href;
  } catch {
    return undefined;
  }
  return undefined;
}
