/**
 * Item 8 — Comparador lado a lado de 2 políticos (modelo puro).
 *
 * Mesma régua para os dois: os campos são os mesmos, na mesma ordem.
 * Lacuna é visível ("sem dado na base") e nunca vira zero fingido — mas
 * zero real, quando a fonte publica zero, continua zero. Períodos
 * diferentes não são comparáveis e isso é dito na linha.
 */
import type { PoliticianListItem } from "@shared/api";

export interface CampoExtraComparavel {
  chave: string;
  rotulo: string;
  valorA: number | string | null;
  valorB: number | string | null;
  periodoA?: string | null;
  periodoB?: string | null;
  fonteA?: string | null;
  fonteB?: string | null;
  /** Como formatar número (ex.: moeda). Sem formatador, número cru pt-BR. */
  formatar?: (valor: number) => string;
}

export interface CelulaComparacao {
  /** null = lacuna. Nunca confundir com 0. */
  valor: number | string | null;
  texto: string;
  lacuna: boolean;
  periodo: string | null;
  fonte: string | null;
}

export interface LinhaComparacao {
  chave: string;
  rotulo: string;
  a: CelulaComparacao;
  b: CelulaComparacao;
  comparavel: boolean;
  aviso: string | null;
}

const TEXTO_LACUNA = "Sem dado na base";

function celula(
  valor: number | string | null | undefined,
  periodo?: string | null,
  fonte?: string | null,
  formatar?: (valor: number) => string,
): CelulaComparacao {
  const vazio = valor === null || valor === undefined || (typeof valor === "string" && !valor.trim());
  if (vazio) return { valor: null, texto: TEXTO_LACUNA, lacuna: true, periodo: periodo ?? null, fonte: fonte ?? null };
  const texto = typeof valor === "number" ? (formatar ? formatar(valor) : valor.toLocaleString("pt-BR")) : String(valor);
  return { valor, texto, lacuna: false, periodo: periodo ?? null, fonte: fonte ?? null };
}

function linha(
  chave: string,
  rotulo: string,
  a: CelulaComparacao,
  b: CelulaComparacao,
): LinhaComparacao {
  const periodosDiferentes = !!a.periodo && !!b.periodo && a.periodo !== b.periodo;
  const algumaLacuna = a.lacuna || b.lacuna;
  return {
    chave,
    rotulo,
    a,
    b,
    comparavel: !periodosDiferentes && !algumaLacuna,
    aviso: periodosDiferentes
      ? `Períodos diferentes (${a.periodo} × ${b.periodo}): não comparar diretamente.`
      : algumaLacuna
        ? "Lacuna em pelo menos um lado: ausência de dado não é zero nem desvantagem."
        : null,
  };
}

/**
 * Régua fixa a partir de PoliticianListItem (tipo existente, só leitura) +
 * campos extras que a integração ligar (patrimônio, presença, votos etc.,
 * sempre com período/fonte por lado).
 */
export function montarComparacao(
  politicoA: PoliticianListItem,
  politicoB: PoliticianListItem,
  camposExtras: CampoExtraComparavel[] = [],
): LinhaComparacao[] {
  const fixas: LinhaComparacao[] = [
    linha("cargo", "Cargo", celula(politicoA.cargo), celula(politicoB.cargo)),
    linha("casa", "Casa / órgão", celula(politicoA.casa), celula(politicoB.casa)),
    linha("partido", "Partido", celula(politicoA.partidoNome || politicoA.partido), celula(politicoB.partidoNome || politicoB.partido)),
    linha("estado", "Estado", celula(politicoA.estado), celula(politicoB.estado)),
    linha("statusAtual", "Situação atual", celula(politicoA.statusAtual), celula(politicoB.statusAtual)),
  ];
  const extras = camposExtras.map((campo) =>
    linha(
      campo.chave,
      campo.rotulo,
      celula(campo.valorA, campo.periodoA, campo.fonteA, campo.formatar),
      celula(campo.valorB, campo.periodoB, campo.fonteB, campo.formatar),
    ),
  );
  return [...fixas, ...extras];
}
