/**
 * Lista 50, Rodada 5, itens 43 e 44 — Correção cidadã e zeladoria com
 * moderação: a visão PÚBLICA das duas filas.
 *
 * O domínio já existe e já está fiado (server/routes/filas.ts, atrás de
 * flag desligada por padrão, decisão só admin):
 * - 43: server/rodada4/correction.ts — nasce `pendente`, prova (link
 *   público) obrigatória, trilha append-only, aceitar não publica sozinho.
 * - 44: server/lista3/rodada4/zeladoria.ts — nasce `pendente`, nome/
 *   contato internos e opcionais, visão pública só agregada.
 *
 * O que faltava era a fronteira pública explícita e testável das duas:
 * aqui, o que pode sair para o cidadão é construído por whitelist.
 * Correção: só id, status, datas e ações da trilha (sem nota do revisor,
 * sem e-mail, sem texto do pedido). Zeladoria: só o agregado da Lista 3,
 * com varredura que recusa qualquer chave pessoal/coordenada que um dia
 * vaze para o objeto público. Nenhuma rota de escrita nova é criada;
 * abrir as flags continua decisão de Jefferson com revisor nomeado.
 */
import type { CorrectionRequest } from "../../rodada4/correction";
import {
  resumirZeladoriaPublico,
  type ReporteZeladoria,
  type ResumoPublicoZeladoria,
} from "../../lista3/rodada4/zeladoria";

export type VisaoPublicaCorrecao = {
  id: string;
  status: CorrectionRequest["status"];
  criadaEm: string;
  atualizadaEm: string;
  /** Só ação/data/ator: a justificativa do revisor é interna. */
  trilha: Array<{ em: string; ator: "sistema" | "revisor"; acao: string }>;
  nota: string;
};

export function visaoPublicaCorrecao(req: CorrectionRequest): VisaoPublicaCorrecao {
  return {
    id: req.id,
    status: req.status,
    criadaEm: req.createdAt,
    atualizadaEm: req.updatedAt,
    trilha: req.trail.map((t) => ({ em: t.at, ator: t.actor, acao: t.action })),
    nota: "Pedido em fila de moderação: nada é publicado automaticamente e aceitar o pedido não corrige o dado sozinho — a correção é ato separado, com fonte.",
  };
}

export type ResumoPublicoCorrecoes = {
  total: number;
  porStatus: Record<string, number>;
  nota: string;
};

/** Agregado público da fila de correções: contagens, nunca pedidos individuais. */
export function resumirCorrecoesPublico(
  pedidos: readonly CorrectionRequest[],
): ResumoPublicoCorrecoes {
  const porStatus: Record<string, number> = {};
  for (const p of pedidos) porStatus[p.status] = (porStatus[p.status] ?? 0) + 1;
  return {
    total: pedidos.length,
    porStatus,
    nota: "Contagens agregadas da fila de moderação. Texto do pedido, prova enviada e contato de quem pediu nunca são públicos.",
  };
}

const CHAVES_PROIBIDAS_PUBLICO =
  /^(nome|contato|email|telefone|latitude|longitude|foto|descricao|endereco|bairro|referenciaInterna|trail|trilha)$/i;

/**
 * Varredura estrutural: se qualquer chave pessoal/coordenada aparecer em
 * qualquer nível do objeto público, a visão é recusada (erro), não
 * "limpa em silêncio" — vazamento tem de quebrar alto, não passar.
 */
export function garantirSemDadoPessoalPublico(objeto: unknown, caminho = "$"): void {
  if (Array.isArray(objeto)) {
    objeto.forEach((item, i) => garantirSemDadoPessoalPublico(item, `${caminho}[${i}]`));
    return;
  }
  if (objeto && typeof objeto === "object") {
    for (const [chave, valor] of Object.entries(objeto)) {
      if (CHAVES_PROIBIDAS_PUBLICO.test(chave)) {
        throw new Error(
          `visão pública recusada: chave pessoal/coordenada "${chave}" em ${caminho}`,
        );
      }
      garantirSemDadoPessoalPublico(valor, `${caminho}.${chave}`);
    }
  }
}

/** Única visão pública da zeladoria: agregado da Lista 3 + varredura. */
export function visaoPublicaZeladoria(
  reportes: readonly ReporteZeladoria[],
): ResumoPublicoZeladoria {
  const resumo = resumirZeladoriaPublico([...reportes]);
  garantirSemDadoPessoalPublico(resumo);
  return resumo;
}
