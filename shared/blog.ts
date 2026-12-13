/**
 * Blog automatizado de notícias — contrato compartilhado.
 *
 * Regras estruturais:
 * - Post nasce rascunho; só publica com revisão editorial registrada
 *   (revisor identificado + data). Sem revisor, nada publica.
 * - Número só aparece se estiver literalmente na fonte coletada e citado.
 * - Imprensa é camada rotulada; fonte oficial é fato atribuído à fonte.
 * - Investigação noticiada não é condenação (presunção de inocência).
 */

export const BLOG_CATEGORIES = [
  "politica",
  "economia",
  "cidade",
  "contratos",
  "escandalos-monitoramento",
] as const;
export type BlogCategory = (typeof BLOG_CATEGORIES)[number];

export const BLOG_CATEGORY_LABELS: Record<BlogCategory, string> = {
  politica: "Política",
  economia: "Economia",
  cidade: "Cidade",
  contratos: "Contratos",
  "escandalos-monitoramento": "Escândalos (monitoramento)",
};

export type BlogSourceKind = "oficial" | "imprensa";

export interface BlogSourceRef {
  sourceId: string;
  sourceName: string;
  kind: BlogSourceKind;
  url: string;
  publishedAt: string | null;
  collectedAt: string;
}

export interface BlogNumberClaim {
  /** Trecho literal da fonte que contém o número. */
  excerpt: string;
  sourceUrl: string;
}

export type BlogPostStatus = "rascunho" | "em_revisao" | "publicado" | "rejeitado";

export interface BlogPost {
  id: string;
  slug: string;
  /** Título próprio, gerado por regra a partir do tema — nunca manchete copiada de veículo. */
  title: string;
  category: BlogCategory;
  /** Resumo automático em linguagem simples, rotulado como tal na UI. */
  summary: string;
  summaryIsAutomatic: true;
  /** Fatos atribuídos às fontes coletadas. */
  facts: string[];
  /** Inferências/leitura, separadas dos fatos. Pode ser vazio. */
  inferences: string[];
  numbers: BlogNumberClaim[];
  /** Divergência explícita entre fontes, quando houver. */
  divergence: string | null;
  /** Contraditório quando a própria fonte trouxer. */
  counterpoint: string | null;
  howItAffectsYou: string | null;
  sources: BlogSourceRef[];
  /** Vínculos só com documento/fonte verificável. */
  politicianSlugs: string[];
  city: { uf: string; ibgeId: string; name: string } | null;
  status: BlogPostStatus;
  reviewerId: string | null;
  reviewedAt: string | null;
  publishedAt: string | null;
  createdAt: string;
  updatedAt: string;
}

export interface BlogCollectionReport {
  collected: number;
  deduplicated: number;
  rejected: number;
  draftsCreated: number;
  rejectionReasons: Record<string, number>;
  sourceErrors: Record<string, string>;
}
