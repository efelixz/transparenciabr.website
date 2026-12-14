/**
 * Lista 50 · Rodada 2 (itens 11–20) — camada de LIGAÇÃO.
 *
 * As listas anteriores criaram os módulos puros (ficha 30s, voto decisivo,
 * quem financia, promessas, discurso×voto, linha do tempo, card, busca,
 * eleição) e até rotas próprias — mas montadas em server/index.ts SEM
 * loaders, e sem nenhum bloco no perfil. Esta rodada não recria regra
 * nenhuma: ela define o contrato único de loaders que o coordenador injeta
 * (ligando cada módulo à base real) e o envelope de bloco que o perfil
 * consome, com lacuna nomeada quando o loader não existe, devolve vazio ou
 * falha. Nenhum dado é inventado aqui; gate editorial (promessas/discurso)
 * continua sendo o dos módulos originais.
 */
import type { PoliticianListItem } from "@shared/api";
import type { EntradaFicha30s } from "../../lista4/rodada2/ficha30s";
import type { DoacaoEntrada } from "../../lista4/rodada2/quemFinancia";
import type { VotacaoEntrada } from "../../lista4/rodada2/votoDecisivo";
import type { FonteOficial } from "../../lista4/rodada2/fonte";
import type { Promessa } from "../../rodada2/promessas";
import type {
  ContextoRevisado, LeituraEditorial, PosicaoDocumentada, VotoNominalDocumentado,
} from "../../rodada2/discursoVoto";
import type { PersonTimelineBlocks } from "../../rodada4/timeline";
import type { VoteCardInput } from "../../rodada4/voteCard";
import type { BuscaLoaders } from "../../lista2/rodada1/buscaNatural";
import type { CandidatoTse, Cargo2026 } from "../../lista2/rodada1/eleicao2026";

/** Identidade resolvida do perfil: id (ficha/votos/doações) + slug (promessas/discurso). */
export interface IdentidadePerfil {
  politicoId: string;
  slug: string;
  nome: string | null;
}

export type ParDiscursoVoto = {
  posicao?: PosicaoDocumentada | null;
  voto?: VotoNominalDocumentado | null;
  contexto?: ContextoRevisado | null;
  leituraEditorial?: LeituraEditorial | null;
};

/** Campo extra do comparador (12): valor só entra com fonte oficial. */
export interface CampoExtraBruto {
  chave: string;
  rotulo: string;
  valor: number | string | null;
  periodo?: string | null;
  fonte?: FonteOficial | null;
}

export interface PerfilComparavel {
  politico: PoliticianListItem;
  camposExtras?: CampoExtraBruto[];
}

/**
 * Loaders que o coordenador injeta na integração. Todos opcionais: sem
 * loader, o bloco responde lacuna nomeada (nunca dado fingido). Cada loader
 * devolve registros crus das fontes já importadas; validação de fonte,
 * vínculo e gate acontece nos módulos puros reaproveitados.
 */
export interface Lista50Rodada2Deps {
  /** Resolve id-ou-slug da URL para {politicoId, slug, nome}; null = não existe. */
  resolverIdentidade?: (idOuSlug: string) => IdentidadePerfil | null | Promise<IdentidadePerfil | null>;
  /** 11 · entrada da ficha 30s (server/lista4/rodada2/ficha30s). */
  carregarFicha?: (politicoId: string) => EntradaFicha30s | null | Promise<EntradaFicha30s | null>;
  /** 12 · perfil comparável (item da lista existente + campos extras com fonte). */
  carregarPerfilComparavel?: (idOuSlug: string) => PerfilComparavel | null | Promise<PerfilComparavel | null>;
  /** 13 · votações com placar oficial + regra de maioria (lista4/rodada2/votoDecisivo). */
  carregarVotacoes?: (politicoId: string) => VotacaoEntrada[] | Promise<VotacaoEntrada[]>;
  /** 14 · doações documentadas (prestação de contas TSE); filtradas por candidatoId. */
  carregarDoacoes?: () => DoacaoEntrada[] | Promise<DoacaoEntrada[]>;
  /** 15 · promessas do slug (ex.: createPgPromessasStore().listarPorSlug). */
  carregarPromessas?: (slug: string) => Promessa[] | Promise<Promessa[]>;
  /** 16 · pares posição×voto documentados do slug. */
  carregarDiscursoVoto?: (slug: string) => ParDiscursoVoto[] | Promise<ParDiscursoVoto[]>;
  /** 17 · blocos da linha do tempo (cargos/eleições/votos/processos/notícias). */
  carregarLinhaDoTempo?: (politicoId: string) => PersonTimelineBlocks | null | Promise<PersonTimelineBlocks | null>;
  /** 18 · voto escolhido p/ o card; null = sem voto documentado p/ compartilhar. */
  carregarVotoCard?: (politicoId: string, votacaoId?: string) => VoteCardInput | null | Promise<VoteCardInput | null>;
  /** 19 · loaders da busca determinística (lista2/rodada1/buscaNatural). */
  busca?: BuscaLoaders;
  /** 20 · candidaturas oficiais TSE por cargo/UF (lista2/rodada1/eleicao2026). */
  carregarCandidatos?: (cargo: Cargo2026, uf: string | null) => Promise<CandidatoTse[]>;
  /** 20 · eventos extras do calendário (brutos; parse/validação .jus.br no módulo). */
  carregarEventosEleitorais?: () => unknown[] | Promise<unknown[]>;
  /**
   * Gate da fila de revisão editorial (15/16): só quem o coordenador
   * autorizar (ex.: sessão admin) vê a fila; padrão = ninguém (403).
   * A fila nunca é pública e nada nela muda status sozinho.
   */
  autorizarFilaRevisao?: (req: { headers: Record<string, unknown> }) => boolean | Promise<boolean>;
  /** Relógio injetável (testes/fase eleitoral/prazo de promessa). Padrão: hoje. */
  hoje?: () => string;
}

export const hojePadrao = (deps: Lista50Rodada2Deps): string =>
  deps.hoje?.() ?? new Date().toISOString().slice(0, 10);

/** Envelope de bloco ligado ao perfil: estado honesto + lacunas nomeadas. */
export interface BlocoLigado<T> {
  item: number;
  titulo: string;
  estado: "com-dado" | "parcial" | "lacuna";
  /** O que falta e por quê — vazio só quando há dado completo do bloco. */
  lacunas: string[];
  dados: T | null;
}

export const bloco = <T>(
  item: number, titulo: string, estado: BlocoLigado<T>["estado"],
  lacunas: string[], dados: T | null,
): BlocoLigado<T> => ({ item, titulo, estado, lacunas, dados });

/** Loader ausente/falho vira lacuna nomeada do bloco, sem derrubar o perfil. */
export async function tentarLoader<T>(
  loader: (() => T | Promise<T>) | undefined,
  lacunaSemLoader: string,
): Promise<{ valor: T | null; lacuna: string | null }> {
  if (!loader) return { valor: null, lacuna: lacunaSemLoader };
  try {
    return { valor: await loader(), lacuna: null };
  } catch {
    return {
      valor: null,
      lacuna: "Loader deste bloco falhou ao ler a base; exibimos lacuna em vez de dado parcial sem aviso.",
    };
  }
}
