/**
 * Lista 4, Rodada 4 — helpers puros do cliente.
 * Espelham as regras testadas no servidor (server/lista4/rodada4/):
 * CSV anti-injeção, opt-in local sem envio externo, fonte obrigatória.
 * Duplicação consciente: cliente não importa código de servidor.
 */

export const FOCO =
  "focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-primary focus-visible:ring-offset-2 focus-visible:ring-offset-background";
export const ALVO = "min-h-11 min-w-11";

export type Fonte = { nome: string; url: string; coletadoEm: string };

export function fonteValida(fonte: Fonte | null | undefined): boolean {
  if (!fonte?.nome?.trim() || !/^\d{4}-\d{2}-\d{2}$/.test(fonte.coletadoEm ?? "")) return false;
  try {
    const u = new URL(fonte.url);
    return u.protocol === "https:" && /\.(gov|jus|leg|mp|def)\.br$/.test(u.hostname);
  } catch {
    return false;
  }
}

const COLUNAS_SENSIVEIS_LOCAL =
  /(^|_)(cpf|cnpj_pessoal|rg|documento|email|e_mail|senha|password|token|segredo|secret|hash|api_key|private|salt|telefone|celular|endereco|data_nascimento|nascimento|nome_mae|chave_pix)($|_)/i;

export function celulaSegura(valor: string | number | null): string {
  if (valor === null) return "";
  if (typeof valor === "number") return Number.isFinite(valor) ? String(valor) : "";
  const semCpf = valor.replace(/\b\d{3}\.\d{3}\.\d{3}-\d{2}\b/g, "***.***.***-**");
  return /^[\s\uFEFF]*[=+\-@|%]/.test(semCpf) ? `'${semCpf}` : semCpf;
}

export function gerarCsvLocal(ficha: {
  titulo: string;
  colunas: string[];
  linhas: Array<Array<string | number | null>>;
  fonte: Fonte;
}): string {
  if (!fonteValida(ficha.fonte)) throw new Error("export sem fonte oficial recusado");
  for (const coluna of ficha.colunas) {
    const normalizada = coluna.normalize("NFD").replace(/[\u0300-\u036f]/g, "").replace(/[^a-zA-Z0-9]+/g, "_");
    if (COLUNAS_SENSIVEIS_LOCAL.test(normalizada)) {
      throw new Error(`coluna sensível "${coluna}" não pode ser exportada`);
    }
  }
  const campo = (t: string) => (/[",\r\n]/.test(t) ? `"${t.replace(/"/g, '""')}"` : t);
  const linhas = [
    ficha.colunas.map((c) => campo(celulaSegura(c))).join(","),
    ...ficha.linhas.map((l) => l.map((c) => campo(celulaSegura(c))).join(",")),
    "",
    campo(`Fonte: ${ficha.fonte.nome} — ${ficha.fonte.url}`),
    campo(`Data de coleta: ${ficha.fonte.coletadoEm}`),
    campo("Célula vazia significa sem dado na fonte (lacuna), nunca zero."),
  ];
  return linhas.join("\r\n") + "\r\n";
}

// --- Alertas locais (item 17): opt-in explícito, nenhum envio externo ---
export type AssinaturaLocal = {
  ibge: string;
  municipio: string;
  canal: "local";
  consentimentoExplicito: true;
  aceitoEm: string;
  status: "ativa" | "cancelada";
  canceladaEm: string | null;
};

export function criarAssinaturaLocal(entrada: {
  ibge: string;
  municipio: string;
  canal: string;
  marcouOptIn: boolean;
  agoraIso: string;
}): { ok: true; valor: AssinaturaLocal } | { ok: false; erro: string } {
  if (entrada.canal !== "local") {
    return { ok: false, erro: "só existe alerta local; nenhum envio externo é feito" };
  }
  if (!entrada.marcouOptIn) {
    return { ok: false, erro: "marque a caixa de opt-in para ativar (nunca vem pré-marcada)" };
  }
  if (!/^\d{7}$/.test(entrada.ibge)) return { ok: false, erro: "código IBGE deve ter 7 dígitos" };
  return {
    ok: true,
    valor: {
      ibge: entrada.ibge, municipio: entrada.municipio, canal: "local",
      consentimentoExplicito: true, aceitoEm: entrada.agoraIso,
      status: "ativa", canceladaEm: null,
    },
  };
}

/** Dedupe local de avisos por contrato; cancelada não recebe; nada é enviado. */
export function avisosLocais(
  assinatura: AssinaturaLocal | null,
  contratos: Array<{ contratoId: string; ibge: string; titulo: string; fonteUrl: string }>,
  jaVistos: string[],
): Array<{ contratoId: string; titulo: string; fonteUrl: string }> {
  if (!assinatura || assinatura.status !== "ativa") return [];
  const vistos = new Set(jaVistos);
  const novos: Array<{ contratoId: string; titulo: string; fonteUrl: string }> = [];
  for (const c of contratos) {
    if (c.ibge !== assinatura.ibge || vistos.has(c.contratoId)) continue;
    if (!/^https:\/\/[^\s]+\.(gov|jus|leg|mp|def)\.br(\/|$)/.test(c.fonteUrl)) continue;
    vistos.add(c.contratoId);
    novos.push({ contratoId: c.contratoId, titulo: c.titulo, fonteUrl: c.fonteUrl });
  }
  return novos;
}
