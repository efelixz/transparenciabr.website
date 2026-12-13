/**
 * Lista 3, item 20 — Zeladoria cidadã (reporte de problema na cidade).
 *
 * Modelo + validação + fila de moderação, seguindo o padrão de
 * server/rodada4/correction.ts. NÃO há rota pública de escrita neste
 * módulo e nenhuma é montada no registrador: sem store persistente e
 * revisor configurados, abrir escrita pública seria irresponsável
 * (spam, dado pessoal, foto sem moderação). Ver LACUNA_ZELADORIA.
 *
 * Garantias por construção:
 * - NUNCA publica direto: todo reporte nasce `pendente`; só muda por
 *   decisão de revisor registrada na trilha append-only. Aprovar NÃO
 *   publica nem encaminha à prefeitura sozinho (ato separado).
 * - Privacidade de quem reporta: nome/contato são internos, opcionais e
 *   estruturalmente fora da visão pública — que é só AGREGADA (contagens
 *   por categoria/status/município). Não existe listagem pública de
 *   reportes individuais neste módulo.
 * - Localização pública, se um dia exibida, é arredondada (~100 m);
 *   coordenada exata e foto (referência interna opaca) nunca são públicas.
 * - Foto é só metadado validado (tipo/tamanho); base64/data-URL e URL
 *   pública são recusados — upload real exige storage + moderação.
 * - Anti-spam básico: honeypot, tempo mínimo, rate-limit por chave
 *   (reusa SlidingWindowRateLimiter da correção cidadã), limites de
 *   tamanho, link na descrição recusado e sinalização de possível
 *   duplicado para o revisor (sem rejeição automática silenciosa).
 */
import {
  SlidingWindowRateLimiter,
  type RateLimiter,
} from "../../rodada4/correction";
import type { Lacuna } from "../../rodada3/fonte";

export { SlidingWindowRateLimiter };
export type { RateLimiter };

export const LACUNA_ZELADORIA: Lacuna = {
  status: "indisponivel",
  motivo:
    "O reporte de zeladoria ainda não está aberto ao público: falta ligar store persistente, fila de revisão com revisor responsável, storage moderado de fotos e canal de encaminhamento à prefeitura. O modelo, a validação e o componente estão prontos; nenhuma rota pública de escrita foi montada.",
};

export type CategoriaZeladoria =
  | "buraco-na-via"
  | "iluminacao-publica"
  | "lixo-e-entulho"
  | "calcada-danificada"
  | "poda-de-arvore"
  | "vazamento-de-agua"
  | "sinalizacao"
  | "outro";

export const CATEGORIAS_ZELADORIA: Array<{ id: CategoriaZeladoria; rotulo: string }> = [
  { id: "buraco-na-via", rotulo: "Buraco na via" },
  { id: "iluminacao-publica", rotulo: "Iluminação pública apagada" },
  { id: "lixo-e-entulho", rotulo: "Lixo ou entulho acumulado" },
  { id: "calcada-danificada", rotulo: "Calçada danificada" },
  { id: "poda-de-arvore", rotulo: "Árvore precisando de poda" },
  { id: "vazamento-de-agua", rotulo: "Vazamento de água" },
  { id: "sinalizacao", rotulo: "Sinalização danificada ou ausente" },
  { id: "outro", rotulo: "Outro problema de zeladoria" },
];

export type StatusZeladoria =
  | "pendente"
  | "em_revisao"
  | "aprovado_para_encaminhamento"
  | "rejeitado"
  | "precisa_mais_info";

export type FotoReporte = {
  /** Referência opaca interna (storage moderado); nunca URL pública. */
  referenciaInterna: string;
  mimeType: "image/jpeg" | "image/png" | "image/webp";
  tamanhoBytes: number;
};

export type LocalizacaoReporte = {
  latitude: number;
  longitude: number;
};

export interface SubmissaoZeladoria {
  categoria: CategoriaZeladoria;
  descricao: string;
  codigoIbge: string;
  municipioNome: string;
  uf: string;
  bairro?: string;
  enderecoReferencia?: string;
  localizacao?: LocalizacaoReporte;
  foto?: FotoReporte;
  /** INTERNOS e opcionais: nunca públicos, nunca na visão agregada. */
  nomeReportante?: string;
  contatoReportante?: string;
  /** Obrigatório true se houver contato (consentimento para retorno). */
  consenteContato?: boolean;
  /** Honeypot: campo invisível; humano deixa vazio. */
  website?: string;
  formRenderedAt?: number;
}

export interface TrilhaZeladoria {
  at: string;
  actor: "sistema" | "revisor";
  action: string;
  detail?: string;
}

export interface ReporteZeladoria extends Omit<SubmissaoZeladoria, "website" | "formRenderedAt"> {
  id: string;
  status: StatusZeladoria;
  /** Sinal para o revisor: mesmo problema já reportado (não rejeita sozinho). */
  possivelDuplicadoDe?: string;
  createdAt: string;
  updatedAt: string;
  trail: TrilhaZeladoria[];
}

export interface ZeladoriaStore {
  insert(reporte: ReporteZeladoria): Promise<void>;
  get(id: string): Promise<ReporteZeladoria | null>;
  update(reporte: ReporteZeladoria): Promise<void>;
  listByStatus(status: StatusZeladoria, limit: number): Promise<ReporteZeladoria[]>;
  listAll(limit: number): Promise<ReporteZeladoria[]>;
}

/** Store em memória para testes/dev. Produção: implementar sobre Postgres. */
export class InMemoryZeladoriaStore implements ZeladoriaStore {
  private items = new Map<string, ReporteZeladoria>();
  async insert(reporte: ReporteZeladoria) {
    this.items.set(reporte.id, structuredClone(reporte));
  }
  async get(id: string) {
    const found = this.items.get(id);
    return found ? structuredClone(found) : null;
  }
  async update(reporte: ReporteZeladoria) {
    this.items.set(reporte.id, structuredClone(reporte));
  }
  async listByStatus(status: StatusZeladoria, limit: number) {
    return [...this.items.values()]
      .filter((item) => item.status === status)
      .sort((a, b) => a.createdAt.localeCompare(b.createdAt))
      .slice(0, limit)
      .map((item) => structuredClone(item));
  }
  async listAll(limit: number) {
    return [...this.items.values()]
      .sort((a, b) => a.createdAt.localeCompare(b.createdAt))
      .slice(0, limit)
      .map((item) => structuredClone(item));
  }
}

export const MIN_FILL_MS_ZELADORIA = 3000;
export const FOTO_MAX_BYTES = 10 * 1024 * 1024;
const LIMITES = { descricaoMin: 10, descricaoMax: 1000, bairro: 120, endereco: 300, nome: 120, contato: 160 };

export type ValidacaoZeladoria =
  | { ok: true }
  | { ok: false; errors: Record<string, string>; spam?: boolean };

export function validarSubmissaoZeladoria(
  input: SubmissaoZeladoria,
  nowMs = Date.now(),
): ValidacaoZeladoria {
  if (!input || typeof input !== "object") return { ok: false, errors: { form: "Envio inválido." } };
  if (typeof input.website === "string" && input.website.trim()) return { ok: false, errors: { form: "Não foi possível enviar." }, spam: true };
  if (input.formRenderedAt && nowMs - input.formRenderedAt < MIN_FILL_MS_ZELADORIA) {
    return { ok: false, errors: { form: "Envio rápido demais. Revise e tente de novo." }, spam: true };
  }
  const errors: Record<string, string> = {};
  if (!CATEGORIAS_ZELADORIA.some((c) => c.id === input.categoria)) {
    errors.categoria = "Escolha o tipo do problema.";
  }
  const descricao = typeof input.descricao === "string" ? input.descricao.trim() : "";
  if (descricao.length < LIMITES.descricaoMin || descricao.length > LIMITES.descricaoMax) {
    errors.descricao = `Descreva o problema em ${LIMITES.descricaoMin} a ${LIMITES.descricaoMax} caracteres.`;
  } else if (/https?:\/\/|www\./i.test(descricao)) {
    errors.descricao = "Não inclua links na descrição.";
  }
  if (typeof input.codigoIbge !== "string" || !/^\d{7}$/.test(input.codigoIbge)) errors.codigoIbge = "Informe o município (código IBGE de 7 dígitos).";
  if (typeof input.municipioNome !== "string" || !input.municipioNome.trim() || input.municipioNome.length > 120) errors.municipioNome = "Informe o município.";
  if (typeof input.uf !== "string" || !/^[A-Z]{2}$/.test(input.uf)) errors.uf = "UF inválida.";
  if (!(typeof input.bairro === "string" && input.bairro.trim()) && !(typeof input.enderecoReferencia === "string" && input.enderecoReferencia.trim()) && !input.localizacao) {
    errors.localizacao = "Informe bairro, endereço de referência ou localização do problema.";
  }
  if (input.bairro !== undefined && (typeof input.bairro !== "string" || input.bairro.length > LIMITES.bairro)) errors.bairro = "Bairro longo demais.";
  if (input.enderecoReferencia !== undefined && (typeof input.enderecoReferencia !== "string" || input.enderecoReferencia.length > LIMITES.endereco)) {
    errors.enderecoReferencia = "Endereço de referência longo demais.";
  }
  if (input.localizacao) {
    const { latitude, longitude } = input.localizacao;
    if (!Number.isFinite(latitude) || latitude < -34 || latitude > 6) {
      errors.localizacao = "Latitude fora do território brasileiro.";
    }
    if (!Number.isFinite(longitude) || longitude < -74 || longitude > -34) {
      errors.localizacao = "Longitude fora do território brasileiro.";
    }
  }
  if (input.foto) {
    const foto = input.foto;
    // Referência opaca: sem URL/base64 e sem path traversal (../, /, \),
    // para nunca virar caminho de arquivo fora do storage moderado.
    if (
      typeof foto.referenciaInterna !== "string" ||
      !/^[a-zA-Z0-9][a-zA-Z0-9._-]{0,127}$/.test(foto.referenciaInterna.trim()) ||
      foto.referenciaInterna.includes("..")
    ) {
      errors.foto = "Foto deve ser referência interna do upload moderado, não link nem base64.";
    }
    if (!["image/jpeg", "image/png", "image/webp"].includes(foto.mimeType)) {
      errors.foto = "Foto deve ser JPEG, PNG ou WebP.";
    }
    if (!Number.isFinite(foto.tamanhoBytes) || foto.tamanhoBytes <= 0 || foto.tamanhoBytes > FOTO_MAX_BYTES) {
      errors.foto = "Foto acima do tamanho máximo permitido (10 MB).";
    }
  }
  if (input.nomeReportante !== undefined && (typeof input.nomeReportante !== "string" || input.nomeReportante.length > LIMITES.nome)) {
    errors.nomeReportante = "Nome longo demais.";
  }
  if (input.contatoReportante) {
    if (typeof input.contatoReportante !== "string" || input.contatoReportante.length > LIMITES.contato) errors.contatoReportante = "Contato longo demais.";
    if (input.consenteContato !== true) {
      errors.consenteContato = "Para deixar contato, autorize o uso só para retorno sobre este reporte.";
    }
  }
  return Object.keys(errors).length ? { ok: false, errors } : { ok: true };
}

/** Impressão para sinalizar possível duplicado ao revisor. */
export function impressaoReporte(input: Pick<SubmissaoZeladoria, "categoria" | "codigoIbge" | "bairro" | "descricao">): string {
  const normalizar = (t: string) =>
    t.normalize("NFD").replace(/[̀-ͯ]/g, "").toLowerCase().replace(/\s+/g, " ").trim();
  return [input.categoria, input.codigoIbge, normalizar(input.bairro ?? ""), normalizar(input.descricao)].join("|");
}

let sequencia = 0;
export function novoIdZeladoria(now = new Date()): string {
  sequencia += 1;
  return `zel-${now.toISOString().slice(0, 10).replace(/-/g, "")}-${sequencia.toString(36)}${Math.random().toString(36).slice(2, 8)}`;
}

export async function submeterZeladoria(
  store: ZeladoriaStore,
  limiter: RateLimiter,
  rateLimitKey: string,
  input: SubmissaoZeladoria,
  nowMs = Date.now(),
): Promise<
  | { ok: true; reporte: ReporteZeladoria }
  | { ok: false; errors: Record<string, string>; spam?: boolean; rateLimited?: boolean }
> {
  const validacao = validarSubmissaoZeladoria(input, nowMs);
  if (!validacao.ok) return validacao;
  if (!limiter.allow(rateLimitKey, nowMs)) {
    return { ok: false, errors: { form: "Muitos reportes em pouco tempo. Tente mais tarde." }, rateLimited: true };
  }
  const existentes = await store.listAll(500);
  const impressao = impressaoReporte(input);
  const duplicado = existentes.find(
    (r) => r.status !== "rejeitado" && impressaoReporte(r) === impressao,
  );
  const now = new Date(nowMs).toISOString();
  // Whitelist explícita: campo extra do JSON (status, trail, possivelDuplicadoDe,
  // __proto__...) nunca entra no reporte guardado.
  const limpo: Omit<SubmissaoZeladoria, "website" | "formRenderedAt"> = {
    categoria: input.categoria,
    descricao: input.descricao,
    codigoIbge: input.codigoIbge,
    municipioNome: input.municipioNome,
    uf: input.uf,
    ...(input.bairro !== undefined ? { bairro: input.bairro } : {}),
    ...(input.enderecoReferencia !== undefined ? { enderecoReferencia: input.enderecoReferencia } : {}),
    ...(input.localizacao !== undefined ? { localizacao: { latitude: input.localizacao.latitude, longitude: input.localizacao.longitude } } : {}),
    ...(input.foto !== undefined ? { foto: { referenciaInterna: input.foto.referenciaInterna, mimeType: input.foto.mimeType, tamanhoBytes: input.foto.tamanhoBytes } } : {}),
    ...(input.nomeReportante !== undefined ? { nomeReportante: input.nomeReportante } : {}),
    ...(input.contatoReportante !== undefined ? { contatoReportante: input.contatoReportante } : {}),
    ...(input.consenteContato !== undefined ? { consenteContato: input.consenteContato } : {}),
  };
  const reporte: ReporteZeladoria = {
    ...limpo,
    id: novoIdZeladoria(new Date(nowMs)),
    status: "pendente",
    ...(duplicado ? { possivelDuplicadoDe: duplicado.id } : {}),
    createdAt: now,
    updatedAt: now,
    trail: [
      {
        at: now,
        actor: "sistema",
        action: "recebido",
        detail: "Entrou na fila de moderação. Nada foi publicado nem encaminhado.",
      },
    ],
  };
  await store.insert(reporte);
  return { ok: true, reporte };
}

const TRANSICOES: Record<StatusZeladoria, StatusZeladoria[]> = {
  pendente: ["em_revisao", "rejeitado", "precisa_mais_info"],
  em_revisao: ["aprovado_para_encaminhamento", "rejeitado", "precisa_mais_info"],
  precisa_mais_info: ["em_revisao", "rejeitado"],
  aprovado_para_encaminhamento: [],
  rejeitado: [],
};

export async function decidirZeladoria(
  store: ZeladoriaStore,
  id: string,
  decisao: StatusZeladoria,
  notaRevisor: string,
  nowMs = Date.now(),
): Promise<{ ok: true; reporte: ReporteZeladoria } | { ok: false; error: string }> {
  const reporte = await store.get(id);
  if (!reporte) return { ok: false, error: "Reporte não encontrado." };
  if (typeof notaRevisor !== "string" || !notaRevisor.trim() || notaRevisor.length > 2000) return { ok: false, error: "Decisão exige justificativa registrada na trilha." };
  if (!TRANSICOES[reporte.status].includes(decisao)) {
    return { ok: false, error: `Transição inválida: ${reporte.status} → ${decisao}.` };
  }
  const now = new Date(nowMs).toISOString();
  reporte.status = decisao;
  reporte.updatedAt = now;
  reporte.trail.push({
    at: now,
    actor: "revisor",
    action: decisao,
    detail:
      decisao === "aprovado_para_encaminhamento"
        ? `${notaRevisor.trim()} (aprovar não publica nem encaminha sozinho: encaminhamento à prefeitura é ato separado, sem nome/contato de quem reportou.)`
        : notaRevisor.trim(),
  });
  await store.update(reporte);
  return { ok: true, reporte };
}

/**
 * ÚNICA visão pública: contagens agregadas. Estruturalmente sem nome,
 * contato, descrição, foto ou coordenada de qualquer reporte individual.
 */
export type ResumoPublicoZeladoria = {
  totalReportes: number;
  porStatus: Record<string, number>;
  porCategoria: Record<string, number>;
  porMunicipio: Array<{ codigoIbge: string; municipioNome: string; uf: string; total: number }>;
  nota: string;
};

export function resumirZeladoriaPublico(reportes: ReporteZeladoria[]): ResumoPublicoZeladoria {
  const porStatus: Record<string, number> = {};
  const porCategoria: Record<string, number> = {};
  const municipios = new Map<string, { codigoIbge: string; municipioNome: string; uf: string; total: number }>();
  for (const r of reportes) {
    porStatus[r.status] = (porStatus[r.status] ?? 0) + 1;
    porCategoria[r.categoria] = (porCategoria[r.categoria] ?? 0) + 1;
    const atual = municipios.get(r.codigoIbge) ?? {
      codigoIbge: r.codigoIbge,
      municipioNome: r.municipioNome,
      uf: r.uf,
      total: 0,
    };
    atual.total += 1;
    municipios.set(r.codigoIbge, atual);
  }
  return {
    totalReportes: reportes.length,
    porStatus,
    porCategoria,
    porMunicipio: [...municipios.values()].sort((a, b) => b.total - a.total),
    nota: "Contagens agregadas da fila de moderação. Reportes individuais, fotos e dados de quem reportou nunca são públicos.",
  };
}

/** Arredonda coordenada para exibição aproximada (~100 m), se um dia houver mapa público aprovado. */
export function localizacaoAproximada(loc: LocalizacaoReporte): LocalizacaoReporte {
  const arredondar = (n: number) => Math.round(n * 1000) / 1000;
  return { latitude: arredondar(loc.latitude), longitude: arredondar(loc.longitude) };
}
