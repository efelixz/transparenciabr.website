/**
 * Lista 50, Rodada 5, item 41 — Cobertura pública atualizada.
 *
 * Reaproveita o inventário real já publicado em código
 * (shared/cobertura.ts, transcrição de
 * docs/COBERTURA_DADOS_VOTO_CONSCIENTE.md, exibido em /cobertura) e
 * acrescenta a camada que faltava: avaliação executável de frescor e
 * completude do inventário, para a página nunca apresentar inventário
 * velho como atual nem código local como cobertura.
 *
 * Regras por construção:
 * - Código local NUNCA entra na conta de cobertura pública; só o campo
 *   "producao" (verificado no site público na data do inventário) conta,
 *   e mesmo ele é rotulado com a data da verificação.
 * - Não existe percentual de cobertura: não há denominador honesto
 *   (universo total de dados públicos), então percentual seria inventado.
 *   O resumo devolve contagens e idade do inventário, não uma nota.
 * - Inventário vencido (idade > VALIDADE_INVENTARIO_DIAS) ou com campo
 *   vazio/duplicado gera problema nomeado — a UI deve mostrar o aviso,
 *   não esconder.
 */
import {
  COBERTURA_ATUALIZADO_EM,
  COBERTURA_DOCUMENTO_FONTE,
  MODULOS_COBERTURA,
  type ModuloCobertura,
} from "@shared/cobertura";

export { COBERTURA_ATUALIZADO_EM, COBERTURA_DOCUMENTO_FONTE, MODULOS_COBERTURA };
export type { ModuloCobertura };

/** Após isto, o inventário é declarado vencido até nova verificação pública. */
export const VALIDADE_INVENTARIO_DIAS = 30;

export type AvaliacaoInventario = {
  atualizadoEm: string;
  documentoFonte: string;
  /** Idade em dias na data de referência; null se a data é inválida/futura. */
  idadeDias: number | null;
  vencido: boolean;
  totalModulos: number;
  /** Módulos com os três estados preenchidos (produção/local/lacuna). */
  modulosCompletos: number;
  /** Módulos cuja produção declarada é "nada publicado" (não é cobertura). */
  modulosSemNadaPublicado: number;
  problemas: string[];
  /** Lembrete estrutural exibido junto de qualquer resumo. */
  nota: string;
};

const NOTA =
  "Código local pronto não é cobertura: só conta o que foi publicado, importado da fonte oficial e verificado na rota pública, na data indicada. Sem denominador honesto, não exibimos percentual de cobertura.";

function diasEntre(deIso: string, ateIso: string): number | null {
  const de = Date.parse(`${deIso}T12:00:00Z`);
  const ate = Date.parse(ateIso.length === 10 ? `${ateIso}T12:00:00Z` : ateIso);
  if (Number.isNaN(de) || Number.isNaN(ate)) return null;
  const dias = Math.floor((ate - de) / 86_400_000);
  return dias < 0 ? null : dias;
}

export function avaliarInventario(
  modulos: readonly ModuloCobertura[] = MODULOS_COBERTURA,
  atualizadoEm: string = COBERTURA_ATUALIZADO_EM,
  hojeIso: string = new Date().toISOString().slice(0, 10),
): AvaliacaoInventario {
  const problemas: string[] = [];
  const vistos = new Set<string>();
  let completos = 0;
  let semNadaPublicado = 0;
  for (const m of modulos) {
    const nome = m.modulo?.trim();
    if (!nome) {
      problemas.push("módulo sem nome no inventário");
      continue;
    }
    if (vistos.has(nome)) problemas.push(`módulo duplicado no inventário: ${nome}`);
    vistos.add(nome);
    const campos: Array<[string, string]> = [
      ["producao", m.producao],
      ["codigoLocal", m.codigoLocal],
      ["lacuna", m.lacuna],
    ];
    const vazios = campos.filter(([, v]) => !v?.trim()).map(([k]) => k);
    if (vazios.length > 0) {
      problemas.push(`${nome}: campo(s) vazio(s) no inventário: ${vazios.join(", ")}`);
    } else {
      completos += 1;
    }
    if (/^nada publicado/i.test(m.producao?.trim() ?? "")) semNadaPublicado += 1;
  }
  const idadeDias = diasEntre(atualizadoEm, hojeIso);
  if (idadeDias === null) {
    problemas.push(
      `data do inventário inválida ou futura: ${atualizadoEm} (referência ${hojeIso})`,
    );
  }
  const vencido = idadeDias !== null && idadeDias > VALIDADE_INVENTARIO_DIAS;
  if (vencido) {
    problemas.push(
      `inventário vencido: verificado há ${idadeDias} dias (validade ${VALIDADE_INVENTARIO_DIAS}); reverificar no site público antes de apresentar como atual`,
    );
  }
  return {
    atualizadoEm,
    documentoFonte: COBERTURA_DOCUMENTO_FONTE,
    idadeDias,
    vencido,
    totalModulos: modulos.length,
    modulosCompletos: completos,
    modulosSemNadaPublicado: semNadaPublicado,
    problemas,
    nota: NOTA,
  };
}
