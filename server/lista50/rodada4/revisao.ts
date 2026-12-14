import type { BlogPost } from "@shared/blog";
import { publishPost, validatePublishable } from "../../blog/core";
import { rotuloTipoFonte } from "./fontesOficiais";

/**
 * Item 32 — Fila de revisão do admin utilizável (contratos + regras).
 *
 * Reaproveita o gate existente (`publishPost`/`validatePublishable` de
 * server/blog/core.ts): aprovar registra revisor + data e só publica se o
 * gate passar. Esta camada acrescenta o que faltava para uso real:
 * - listar a fila ordenada (mais antigo primeiro) com checklist do gate
 *   ANTES da decisão (o revisor vê o problema sem tentar publicar);
 * - rejeitar EXIGE motivo registrado (a rota atual aceita sem motivo);
 * - trilha de revisão: cada decisão vira um registro imutável
 *   (quem, quando, de→para, motivo) para o coordenador persistir
 *   (tabela sugerida em docs/LISTA50_RODADA4.md — sem migration aqui).
 * Nada aqui publica sozinho: decisão é sempre de um revisor identificado.
 */

export interface EntradaTrilhaRevisao {
  slug: string;
  decisao: "aprovado" | "rejeitado";
  deStatus: BlogPost["status"];
  paraStatus: BlogPost["status"];
  revisorId: string;
  motivo: string | null;
  em: string; // ISO
}

export interface ItemFilaRevisao {
  slug: string;
  titulo: string;
  categoria: BlogPost["category"];
  status: BlogPost["status"];
  criadoEm: string;
  /** Monitoramento exige leitura com presunção de inocência. */
  monitoramento: boolean;
  avisoMonitoramento: string | null;
  fontes: Array<{ nome: string; rotulo: string; url: string }>;
  /** Problemas estruturais que barrariam a publicação (sem contar revisor). */
  problemasGate: string[];
  prontoParaAprovar: boolean;
}

export const AVISO_MONITORAMENTO =
  "Item em monitoramento: investigação ou alegação noticiada não é condenação. Vale a presunção de inocência até decisão judicial.";

/** Checklist pré-decisão: mesmos critérios do gate, exceto o próprio revisor. */
export function problemasEstruturais(post: BlogPost): string[] {
  return validatePublishable({
    ...post,
    reviewerId: post.reviewerId ?? "checklist",
    reviewedAt: post.reviewedAt ?? post.createdAt,
  });
}

export function montarFilaRevisao(posts: BlogPost[]): {
  fila: ItemFilaRevisao[];
  resumo: { total: number; prontos: number; comProblema: number; monitoramento: number };
  estadoVazio: string | null;
} {
  const pendentes = posts
    .filter((p) => p.status === "rascunho" || p.status === "em_revisao")
    .sort((a, b) => a.createdAt.localeCompare(b.createdAt));
  const fila = pendentes.map((post) => {
    const problemasGate = problemasEstruturais(post);
    const monitoramento = post.category === "escandalos-monitoramento";
    return {
      slug: post.slug,
      titulo: post.title,
      categoria: post.category,
      status: post.status,
      criadoEm: post.createdAt,
      monitoramento,
      avisoMonitoramento: monitoramento ? AVISO_MONITORAMENTO : null,
      fontes: post.sources.map((s) => ({
        nome: s.sourceName,
        rotulo: rotuloTipoFonte(s.kind),
        url: s.url,
      })),
      problemasGate,
      prontoParaAprovar: problemasGate.length === 0,
    };
  });
  return {
    fila,
    resumo: {
      total: fila.length,
      prontos: fila.filter((i) => i.prontoParaAprovar).length,
      comProblema: fila.filter((i) => !i.prontoParaAprovar).length,
      monitoramento: fila.filter((i) => i.monitoramento).length,
    },
    estadoVazio:
      fila.length === 0
        ? "Fila vazia: nenhum rascunho aguardando revisão. Coleta nova entra aqui como rascunho — nada é publicado automaticamente."
        : null,
  };
}

export type ResultadoDecisao =
  | { ok: true; post: BlogPost; trilha: EntradaTrilhaRevisao }
  | { ok: false; motivo: string };

/**
 * Aplica a decisão do revisor. Aprovar passa pelo gate editorial existente;
 * rejeitar exige motivo. Post já decidido não muda de estado por aqui.
 */
export function aplicarDecisaoRevisao(
  post: BlogPost,
  decisao: "aprovar" | "rejeitar",
  revisorId: string,
  agora: string,
  motivo?: string | null,
): ResultadoDecisao {
  if (!revisorId?.trim())
    return { ok: false, motivo: "Revisor não identificado: sem revisão registrada, nada publica nem é rejeitado." };
  if (post.status === "publicado")
    return { ok: false, motivo: "Post já publicado; despublicar é outra operação, fora desta fila." };
  if (post.status === "rejeitado")
    return { ok: false, motivo: "Post já rejeitado; nova análise exige novo rascunho coletado." };

  if (decisao === "rejeitar") {
    const motivoLimpo = motivo?.trim() ?? "";
    if (motivoLimpo.length < 3)
      return {
        ok: false,
        motivo: "Rejeição exige motivo registrado (o que está errado ou por que não publica).",
      };
    const rejeitado: BlogPost = {
      ...post,
      status: "rejeitado",
      reviewerId: revisorId,
      reviewedAt: agora,
      updatedAt: agora,
    };
    return {
      ok: true,
      post: rejeitado,
      trilha: {
        slug: post.slug,
        decisao: "rejeitado",
        deStatus: post.status,
        paraStatus: "rejeitado",
        revisorId,
        motivo: motivoLimpo,
        em: agora,
      },
    };
  }

  try {
    const publicado = publishPost(post, revisorId, agora);
    return {
      ok: true,
      post: publicado,
      trilha: {
        slug: post.slug,
        decisao: "aprovado",
        deStatus: post.status,
        paraStatus: "publicado",
        revisorId,
        motivo: motivo?.trim() || null,
        em: agora,
      },
    };
  } catch (error) {
    return {
      ok: false,
      motivo: error instanceof Error ? error.message : "Gate editorial bloqueou a publicação.",
    };
  }
}
