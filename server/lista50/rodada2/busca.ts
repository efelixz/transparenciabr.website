/**
 * Item 19 — Busca em linguagem natural ligada ao produto.
 * O parser determinístico (sem IA) já existia em lista2/rodada1; aqui ele
 * ganha o contrato de produto: pergunta vazia/long demais é recusada com
 * orientação, fora de escopo responde honestamente o que sabe responder
 * (perguntasSuportadas) e loader ausente continua lacuna nomeada.
 */
import {
  PERGUNTAS_SUPORTADAS, responderPergunta, type RespostaBusca,
} from "../../lista2/rodada1/buscaNatural";
import type { Envelope } from "../../lista2/rodada1/tipos";
import type { Lista50Rodada2Deps } from "./contratos";

export const BUSCA_MAX_CARACTERES = 300;

export type ResultadoBuscaLigada =
  | { ok: true; resposta: Envelope<RespostaBusca> }
  | { ok: false; motivo: string; perguntasSuportadas: readonly string[] };

export async function buscarLigado(
  deps: Lista50Rodada2Deps, perguntaBruta: unknown,
): Promise<ResultadoBuscaLigada> {
  const pergunta = typeof perguntaBruta === "string" ? perguntaBruta.trim() : "";
  if (!pergunta) {
    return {
      ok: false,
      motivo: "Informe uma pergunta. A busca é determinística (sem IA) e reconhece padrões fechados — veja os exemplos suportados.",
      perguntasSuportadas: PERGUNTAS_SUPORTADAS,
    };
  }
  if (pergunta.length > BUSCA_MAX_CARACTERES) {
    return {
      ok: false,
      motivo: `Pergunta longa demais (máx. ${BUSCA_MAX_CARACTERES} caracteres). Reformule de forma direta, como nos exemplos.`,
      perguntasSuportadas: PERGUNTAS_SUPORTADAS,
    };
  }
  // Fora de escopo não é erro: responderPergunta devolve lacuna honesta +
  // perguntasSuportadas. A interpretação viaja no envelope p/ transparência.
  return { ok: true, resposta: await responderPergunta(pergunta, deps.busca ?? {}) };
}
