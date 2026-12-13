/**
 * Item 10 — Voto decisivo.
 *
 * Uma votação é "decisiva" para o parlamentar quando REMOVER o voto dele
 * muda matematicamente o resultado, dado o placar oficial e a regra de
 * maioria aplicável àquela votação. Sem placar oficial (fonte) ou sem regra
 * de maioria conhecida, decisividade é null (indeterminado) — nunca
 * afirmamos nem negamos. Empate só é resolvido se a regra declarar o
 * desempate; resultado oficial que conflita com o cálculo também bloqueia.
 */
import { dataIsoValida, fonteOficialValida, lacuna, problemasDaFonte, textoLimpo,
         type FonteOficial, type Lacuna } from "./fonte";

export type RegraMaioria =
  | { tipo: "simples"; empate?: "rejeita" | "aprova"; descricao?: string; fonte?: FonteOficial }
  | { tipo: "absoluta"; totalMembros: number; descricao?: string; fonte?: FonteOficial }
  | { tipo: "qualificada"; fracaoNumerador: number; fracaoDenominador: number;
      base: "membros" | "votos-validos"; totalMembros?: number;
      descricao?: string; fonte?: FonteOficial };

export type VotacaoEntrada = {
  id: string;
  titulo?: string;
  data?: string;
  casa?: string;
  placar: { sim: number; nao: number; abstencoes?: number; ausentes?: number };
  votoParlamentar: "sim" | "nao" | "abstencao" | "ausente";
  regraMaioria?: RegraMaioria | null;
  resultadoOficial?: "aprovado" | "rejeitado";
  fonte?: FonteOficial;
};

export type AvaliacaoVotacao = {
  id: string; titulo: string | null; data: string | null; casa: string | null;
  placar: { sim: number; nao: number; abstencoes: number | null; ausentes: number | null };
  votoParlamentar: VotacaoEntrada["votoParlamentar"];
  placarSemOVoto: { sim: number; nao: number } | null;
  aprovadoComOVoto: boolean | null;
  aprovadoSemOVoto: boolean | null;
  /** true/false só com placar oficial + regra conhecida; senão null. */
  decisivo: boolean | null;
  status: "decisivo" | "nao-decisivo" | "indeterminado";
  motivo: string;
  formula: string | null;
  regraDescricao: string | null;
  fonte: FonteOficial | null;
};

export type ResultadoVotoDecisivo = {
  status: "ok" | "sem-dado";
  politicoId: string;
  avaliacoes: AvaliacaoVotacao[];
  decisivas: AvaliacaoVotacao[];
  resumo: { votacoes: number; decisivas: number; naoDecisivas: number; indeterminadas: number };
  lacuna: Lacuna | null;
  aviso: string;
};

/** true/false = aprovado/rejeitado; null = regra não decide (ex.: empate sem desempate declarado). */
function aprovado(sim: number, nao: number, regra: RegraMaioria): boolean | null {
  switch (regra.tipo) {
    case "simples":
      if (sim > nao) return true;
      if (sim < nao) return false;
      return regra.empate === "aprova" ? true : regra.empate === "rejeita" ? false : null;
    case "absoluta":
      return sim >= Math.floor(regra.totalMembros / 2) + 1;
    case "qualificada": {
      const base = regra.base === "membros" ? (regra.totalMembros as number) : sim + nao;
      return sim >= Math.ceil((regra.fracaoNumerador / regra.fracaoDenominador) * base);
    }
  }
}

function problemasDaRegra(regra: RegraMaioria | null | undefined): string[] {
  if (!regra) return ["regra de maioria da votação não conhecida"];
  const p: string[] = [];
  if (regra.tipo === "absoluta" && (!Number.isInteger(regra.totalMembros) || regra.totalMembros <= 0))
    p.push("maioria absoluta sem total de membros válido");
  if (regra.tipo === "qualificada") {
    if (!Number.isInteger(regra.fracaoNumerador) || !Number.isInteger(regra.fracaoDenominador) ||
        regra.fracaoNumerador <= 0 || regra.fracaoDenominador <= 0 ||
        regra.fracaoNumerador > regra.fracaoDenominador)
      p.push("maioria qualificada sem fração válida");
    if (regra.base === "membros" && (!Number.isInteger(regra.totalMembros) || (regra.totalMembros ?? 0) <= 0))
      p.push("maioria qualificada sobre membros sem total de membros válido");
    if (regra.base !== "membros" && regra.base !== "votos-validos")
      p.push("maioria qualificada sem base declarada (membros | votos-validos)");
  }
  if (regra.tipo !== "simples" && regra.tipo !== "absoluta" && regra.tipo !== "qualificada")
    p.push("tipo de maioria desconhecido");
  return p;
}

function descreverRegra(regra: RegraMaioria): string {
  const extra = textoLimpo(regra.descricao);
  const base = regra.tipo === "simples"
    ? `maioria simples (sim > não${regra.empate ? `; empate ${regra.empate}` : "; desempate não declarado"})`
    : regra.tipo === "absoluta"
      ? `maioria absoluta (sim ≥ ${Math.floor(regra.totalMembros / 2) + 1} de ${regra.totalMembros} membros)`
      : `maioria qualificada de ${regra.fracaoNumerador}/${regra.fracaoDenominador} sobre ${regra.base === "membros" ? `${regra.totalMembros} membros` : "votos válidos (sim+não)"}`;
  return extra ? `${base} — ${extra}` : base;
}

export function avaliarVotacao(v: VotacaoEntrada): AvaliacaoVotacao {
  const placar = {
    sim: v.placar?.sim, nao: v.placar?.nao,
    abstencoes: Number.isInteger(v.placar?.abstencoes) ? (v.placar.abstencoes as number) : null,
    ausentes: Number.isInteger(v.placar?.ausentes) ? (v.placar.ausentes as number) : null,
  };
  const comum = {
    id: v.id, titulo: textoLimpo(v.titulo),
    data: dataIsoValida(v.data) ? v.data : null, casa: textoLimpo(v.casa),
    placar: placar as AvaliacaoVotacao["placar"], votoParlamentar: v.votoParlamentar,
    fonte: fonteOficialValida(v.fonte) ? v.fonte : null,
    regraDescricao: v.regraMaioria && problemasDaRegra(v.regraMaioria).length === 0
      ? descreverRegra(v.regraMaioria) : null,
  };
  const indeterminado = (motivo: string): AvaliacaoVotacao => ({
    ...comum, placarSemOVoto: null, aprovadoComOVoto: null, aprovadoSemOVoto: null,
    decisivo: null, status: "indeterminado", motivo, formula: null,
  });

  if (!Number.isInteger(placar.sim) || !Number.isInteger(placar.nao) || placar.sim < 0 || placar.nao < 0)
    return indeterminado("Placar sem contagens inteiras válidas de sim/não: decisividade não afirmada.");
  if (!fonteOficialValida(v.fonte))
    return indeterminado(`Placar sem fonte oficial identificada (${problemasDaFonte(v.fonte).join("; ")}): decisividade não afirmada.`);
  const problemasRegra = problemasDaRegra(v.regraMaioria);
  if (problemasRegra.length)
    return indeterminado(`Sem regra de maioria conhecida desta votação (${problemasRegra.join("; ")}): não afirmamos decisividade.`);
  const regra = v.regraMaioria as RegraMaioria;

  if ((v.votoParlamentar === "sim" && placar.sim < 1) ||
      (v.votoParlamentar === "nao" && placar.nao < 1))
    return indeterminado("Voto do parlamentar incompatível com o placar oficial (ex.: voto 'sim' com zero votos sim): inconsistência bloqueia a afirmação.");

  const sem = {
    sim: placar.sim - (v.votoParlamentar === "sim" ? 1 : 0),
    nao: placar.nao - (v.votoParlamentar === "nao" ? 1 : 0),
  };
  const comResultado = aprovado(placar.sim, placar.nao, regra);
  const semResultado = aprovado(sem.sim, sem.nao, regra);
  if (comResultado === null || semResultado === null)
    return indeterminado("O resultado (com ou sem o voto) cai em empate e a regra não declara o desempate: decisividade indeterminada.");
  if (v.resultadoOficial && (v.resultadoOficial === "aprovado") !== comResultado)
    return indeterminado(`Resultado oficial declarado (${v.resultadoOficial}) conflita com o placar+regra informados: não afirmamos decisividade até a fonte fechar.`);

  const decisivo = comResultado !== semResultado;
  return {
    ...comum, placarSemOVoto: sem,
    aprovadoComOVoto: comResultado, aprovadoSemOVoto: semResultado,
    decisivo, status: decisivo ? "decisivo" : "nao-decisivo",
    motivo: decisivo
      ? `Remover o voto (${v.votoParlamentar}) muda o resultado de ${comResultado ? "aprovado" : "rejeitado"} para ${semResultado ? "aprovado" : "rejeitado"}: voto matematicamente decisivo neste placar.`
      : `Remover o voto (${v.votoParlamentar}) mantém o resultado (${comResultado ? "aprovado" : "rejeitado"}): não decisivo neste placar.`,
    formula: `placar oficial ${placar.sim} sim × ${placar.nao} não; sem o voto do parlamentar: ${sem.sim} sim × ${sem.nao} não; regra: ${descreverRegra(regra)}; decisivo ⇔ resultado(com) ≠ resultado(sem).`,
  };
}

export function avaliarVotosDecisivos(politicoId: string, votacoes: VotacaoEntrada[]): ResultadoVotoDecisivo {
  const avaliacoes = (votacoes ?? []).map(avaliarVotacao);
  const decisivas = avaliacoes.filter((a) => a.decisivo === true);
  return {
    status: avaliacoes.length ? "ok" : "sem-dado",
    politicoId, avaliacoes, decisivas,
    resumo: {
      votacoes: avaliacoes.length, decisivas: decisivas.length,
      naoDecisivas: avaliacoes.filter((a) => a.decisivo === false).length,
      indeterminadas: avaliacoes.filter((a) => a.decisivo === null).length,
    },
    lacuna: avaliacoes.length ? null : lacuna(
      "Nenhuma votação com placar oficial carregada para este parlamentar — lacuna, não ausência de votos decisivos."),
    aviso: "Decisivo aqui é só matemática do placar: remover aquele voto mudaria o resultado dada a regra de maioria da votação. Não mede importância política, negociação nem mérito do voto.",
  };
}
