/**
 * Lista 50, Rodada 5, item 42 — "Como trabalhamos" completo.
 *
 * A página já existe (client/pages/ComoTrabalhamos.tsx, Lista 5) com
 * metodologia/fontes/gate/correções e contato sem inventar canal. O que
 * esta rodada acrescenta é a auditoria executável de completude: as
 * seções obrigatórias viram contrato testável, e qualquer e-mail/telefone
 * que apareça no texto e não seja o canal já publicado nos Termos é
 * apontado como contato inventado — a página não pode ganhar um canal
 * novo por descuido de edição.
 *
 * Contato publicado (fonte: client/pages/Termos.tsx, linha do mailto):
 * contato@transparenciabr.com.br. Telefone e endereço postal NÃO estão
 * confirmados no site; se aparecerem no texto auditado, é problema.
 */

export const CONTATO_PUBLICADO = "contato@transparenciabr.com.br";

export type SecaoObrigatoria = {
  id: string;
  titulo: string;
  /** Marcadores (minúsculos, sem acento) dos quais ao menos um deve existir. */
  marcadores: string[];
};

export const SECOES_OBRIGATORIAS: readonly SecaoObrigatoria[] = [
  { id: "fontes", titulo: "Fontes oficiais separadas de notícia", marcadores: ["fonte oficial", "fontes oficiais"] },
  { id: "imprensa", titulo: "Camada de imprensa rotulada, nunca somada", marcadores: ["imprensa noticiou", "camada separada"] },
  { id: "lacuna-nao-zero", titulo: "Dado ausente não é zero", marcadores: ["nao e zero", "ausencia de dado"] },
  { id: "presuncao", titulo: "Monitoramento não é acusação / presunção de inocência", marcadores: ["monitoramento nao e acusacao", "presuncao"] },
  { id: "gate", titulo: "Gate editorial (revisão antes de publicar)", marcadores: ["gate editorial", "revisao editorial"] },
  { id: "correcoes", titulo: "Correções e contestação", marcadores: ["correcao e contestacao", "pedir correcao"] },
  { id: "cobertura", titulo: "Página de cobertura / estado de cada módulo", marcadores: ["pagina de cobertura", "status de cobertura"] },
  { id: "score", titulo: "Score sem somar completude e confirmação", marcadores: ["completude da coleta"] },
  { id: "contato", titulo: "Contato publicado, sem canal inventado", marcadores: ["termos de uso"] },
];

export type AuditoriaMetodologia = {
  secoesPresentes: string[];
  secoesAusentes: string[];
  /** E-mails/telefones no texto que não são o canal publicado. */
  contatosNaoPublicados: string[];
  problemas: string[];
  completa: boolean;
};

const semAcento = (t: string) =>
  t.normalize("NFD").replace(/[̀-ͯ]/g, "").toLowerCase();

export function auditarMetodologia(texto: string): AuditoriaMetodologia {
  const normalizado = semAcento(texto ?? "");
  const presentes: string[] = [];
  const ausentes: string[] = [];
  for (const secao of SECOES_OBRIGATORIAS) {
    if (secao.marcadores.some((m) => normalizado.includes(m))) presentes.push(secao.id);
    else ausentes.push(secao.id);
  }
  const emails = [...new Set((texto ?? "").match(/[\w.+-]+@[\w-]+\.[\w.]+/g) ?? [])];
  const contatosNaoPublicados = emails.filter(
    (e) => e.toLowerCase() !== CONTATO_PUBLICADO,
  );
  // Telefone brasileiro formatado no texto = canal não confirmado.
  const telefones = (texto ?? "").match(/\(?\d{2}\)?\s?9?\d{4}-\d{4}/g) ?? [];
  for (const tel of telefones) contatosNaoPublicados.push(tel);
  const problemas: string[] = [
    ...ausentes.map((id) => `seção obrigatória ausente em /como-trabalhamos: ${id}`),
    ...contatosNaoPublicados.map(
      (c) => `contato não publicado nos Termos apareceu no texto: ${c} (não inventar canal)`,
    ),
  ];
  return {
    secoesPresentes: presentes,
    secoesAusentes: ausentes,
    contatosNaoPublicados,
    problemas,
    completa: problemas.length === 0,
  };
}
