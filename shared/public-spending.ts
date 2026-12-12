/**
 * Gastos com dinheiro público — duas camadas que nunca se misturam.
 *
 * Camada 1 (oficial): número só com fonte primária oficial verificável.
 * Camada 2 (imprensa): alegação noticiada, rotulada, nunca somada à oficial
 * e nunca apresentada como fato confirmado.
 */

export type PublicSpendingCategory =
  | "remuneracao"
  | "cota_parlamentar"
  | "diarias_viagens"
  | "cartao_corporativo"
  | "estrutura_gabinete"
  | "eventos_viagens_orgao";

export const PUBLIC_SPENDING_CATEGORY_LABELS: Record<PublicSpendingCategory, string> = {
  remuneracao: "Remuneração / subsídio oficial",
  cota_parlamentar: "Cota parlamentar (CEAP/CEAPS ou equivalente)",
  diarias_viagens: "Diárias e viagens oficiais",
  cartao_corporativo: "Cartão corporativo (CPGF)",
  estrutura_gabinete: "Estrutura do órgão/gabinete (não é gasto pessoal)",
  eventos_viagens_orgao: "Eventos e viagens custeados pelo órgão",
};

/** Categorias de estrutura nunca são gasto pessoal e nunca entram em total pessoal. */
export const STRUCTURE_CATEGORIES: ReadonlySet<PublicSpendingCategory> = new Set([
  "estrutura_gabinete",
  "eventos_viagens_orgao",
]);

export interface PublicSpendingRecord {
  category: PublicSpendingCategory;
  /** true quando é custo da estrutura/órgão, não da pessoa. */
  isStructure: boolean;
  amountCents: number;
  /** Período de competência, ex.: "2025-01" ou "2025". */
  period: string;
  payerOrganization: string;
  description: string;
  /** Fonte primária oficial — obrigatória para exibir qualquer número. */
  sourceName: string;
  sourceUrl: string;
  collectedAt: string;
  limitation: string | null;
  recordCount: number;
}

export interface PublicSpendingGap {
  category: PublicSpendingCategory;
  reason: "sigilo" | "sem_fonte" | "chave_api" | "nao_aplicavel" | "aguardando_importacao";
  description: string;
  sourceName: string | null;
  sourceUrl: string | null;
  /** Valor agregado sob sigilo quando a própria fonte o publica (ex.: linhas "Sigiloso" do CPGF). */
  sealedAmountCents: number | null;
  sealedRecordCount: number | null;
  period: string | null;
}

export interface PublicSpendingProfile {
  slug: string;
  personName: string;
  roleNote: string | null;
  /** Registros oficiais por categoria. Não existe total somado entre categorias. */
  records: PublicSpendingRecord[];
  gaps: PublicSpendingGap[];
  press: PressLayerItem[];
  pressIndependentOrigins: number;
  collectedAt: string | null;
  methodologyNote: string;
}

/* ---------------- Camada 2: imprensa (não oficial) ---------------- */

export type PressClaimType = "custo_alegado" | "investigacao" | "denuncia" | "processo" | "decisao" | "outro";

export const PRESS_CLAIM_LABELS: Record<PressClaimType, string> = {
  custo_alegado: "Custo alegado",
  investigacao: "Investigação noticiada",
  denuncia: "Denúncia noticiada",
  processo: "Processo noticiado",
  decisao: "Decisão noticiada",
  outro: "Notícia",
};

export interface PressLayerItem {
  title: string;
  summary: string | null;
  publisher: string;
  url: string;
  publishedAt: string | null;
  claimType: PressClaimType;
  /** Valor alegado pela matéria — nunca somado ao oficial nem entre matérias. */
  allegedAmountCents: number | null;
  allegedPeriod: string | null;
  allegedCoverage: string | null;
  proceduralStatus: string | null;
  /** Contraditório/posição do citado quando a matéria traz. */
  responseNote: string | null;
  /** Origem independente após deduplicação de republicação/sindicação. */
  originKey: string;
  republicationCount: number;
  /** Divergência explícita contra dado oficial ou outra notícia, sem vencedor. */
  divergenceNote: string | null;
}
