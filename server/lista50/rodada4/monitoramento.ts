import type { BlogPost } from "@shared/blog";
import { CURATED_SCANDAL_DOSSIERS } from "../../data/curatedScandalDossiers";
import {
  evaluateDossierReadiness,
  PRESUNCAO_INOCENCIA_DOSSIE,
} from "../../dossier/curatedDossierModel";
import { rotuloTipoFonte } from "./fontesOficiais";
import { AVISO_MONITORAMENTO } from "./revisao";

/**
 * Itens 39–40 — Monitoramento sem promover e dossiês seed com gate.
 *
 * 39: item de monitoramento (blog ou fila) NUNCA vira acusação/dossiê por
 * esta camada: `promovido` é sempre false e a tentativa de promover é
 * recusada em código, com o caminho real nomeado (documento primário +
 * vínculo pessoa-documento + contraditório + revisão dupla, fora do blog).
 * 40: os dossiês seed existentes (server/data/curatedScandalDossiers.ts,
 * semeados por server/pipeline/monitoramentoCli.ts de forma idempotente)
 * são auditados contra o gate existente. O segundo revisor segue PENDENTE
 * — decisão de Jefferson, nomeada como lacuna — e, sem ele (e sem o resto
 * do checklist), o número de dossiês confirmados é ZERO por desenho.
 */

export interface ItemMonitoramento {
  slug: string;
  titulo: string;
  status: BlogPost["status"];
  rotulo: string;
  presuncaoInocencia: string;
  fontes: Array<{ nome: string; rotulo: string; url: string }>;
  promovido: false;
  podePromoverPorAqui: false;
  motivoNaoPromove: string;
}

export const ROTULO_MONITORAMENTO =
  "Em monitoramento — notícia/alegação não confirmada (não é acusação)";

export const CAMINHO_PROMOCAO =
  "Sair de monitoramento exige, fora do blog: documento primário oficial, vínculo pessoa-documento conferido, contraditório registrado e revisão dupla (segundo revisor). Manchete, repetição entre veículos ou aprovação de post não promovem item a dossiê.";

export function listarMonitoramento(posts: BlogPost[]): {
  itens: ItemMonitoramento[];
  total: number;
  promovidos: 0;
  estadoVazio: string | null;
} {
  const itens = posts
    .filter((p) => p.category === "escandalos-monitoramento")
    .map((post) => ({
      slug: post.slug,
      titulo: post.title,
      status: post.status,
      rotulo: ROTULO_MONITORAMENTO,
      presuncaoInocencia: AVISO_MONITORAMENTO,
      fontes: post.sources.map((s) => ({
        nome: s.sourceName,
        rotulo: rotuloTipoFonte(s.kind),
        url: s.url,
      })),
      promovido: false as const,
      podePromoverPorAqui: false as const,
      motivoNaoPromove: CAMINHO_PROMOCAO,
    }));
  return {
    itens,
    total: itens.length,
    promovidos: 0,
    estadoVazio:
      itens.length === 0
        ? "Nenhum item em monitoramento no blog agora. Quando houver, ele aparece rotulado como não confirmado, com presunção de inocência."
        : null,
  };
}

/** Promoção por esta camada é sempre recusada — por desenho, não por bug. */
export function tentarPromoverMonitoramento(_slug: string): {
  ok: false;
  motivo: string;
} {
  return { ok: false, motivo: `Promoção recusada. ${CAMINHO_PROMOCAO}` };
}

export interface DossieSeedAuditado {
  id: string;
  titulo: string;
  reviewStatus: string;
  publicavelComoDossie: boolean;
  gatePronto: boolean;
  lacunasGate: string[];
  segundoRevisor: string;
  confirmado: boolean;
}

export function auditarDossiesSeed(opts: {
  /** Nome do segundo revisor, quando Jefferson decidir. Hoje: pendente. */
  segundoRevisorNomeado?: string | null;
} = {}): {
  dossies: DossieSeedAuditado[];
  total: number;
  confirmados: number;
  segundoRevisor: string;
  presuncaoInocencia: string;
  seed: string;
  lacuna: string;
} {
  const nomeado = opts.segundoRevisorNomeado?.trim() || null;
  const segundoRevisor = nomeado
    ? `Segundo revisor nomeado: ${nomeado} (assinatura no dossiê ainda é exigida pelo gate).`
    : "Segundo revisor PENDENTE — quem revisa os dossiês é decisão de Jefferson. Sem ele, nenhum dossiê é confirmado.";
  const dossies = CURATED_SCANDAL_DOSSIERS.map((dossier) => {
    const readiness = evaluateDossierReadiness(dossier);
    // Confirmado exige TUDO: gate pronto + promoção editorial registrada
    // no próprio dossiê + segundo revisor nomeado. Hoje: zero.
    const confirmado =
      readiness.ready &&
      dossier.reviewStatus === "dossie_confirmado" &&
      dossier.publicavelComoDossie &&
      Boolean(nomeado);
    return {
      id: dossier.id,
      titulo: dossier.titulo,
      reviewStatus: dossier.reviewStatus,
      publicavelComoDossie: dossier.publicavelComoDossie,
      gatePronto: readiness.ready,
      lacunasGate: readiness.missing,
      segundoRevisor,
      confirmado,
    };
  });
  return {
    dossies,
    total: dossies.length,
    confirmados: dossies.filter((d) => d.confirmado).length,
    segundoRevisor,
    presuncaoInocencia: PRESUNCAO_INOCENCIA_DOSSIE,
    seed:
      "Seed existente e idempotente: `pnpm scandals:dossies:seed` (server/pipeline/monitoramentoCli.ts) insere na fila editorial sem sobrescrever progresso; reexecutar não promove nada.",
    lacuna: nomeado
      ? "Mesmo com segundo revisor nomeado, cada dossiê ainda precisa fechar o checklist do gate e ser promovido editorialmente no registro."
      : "Sem segundo revisor nomeado por Jefferson, dossiês confirmados = 0 por desenho. Nomear o revisor é a decisão que destrava a revisão dupla.",
  };
}
