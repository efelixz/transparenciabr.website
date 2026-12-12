import { normalizarTexto, type Envelope } from "./tipos";

/**
 * Item 1 — Busca em linguagem natural DETERMINÍSTICA (sem IA).
 * Um parser de padrões reconhece um conjunto fechado de intenções e chama
 * loaders injetáveis sobre dados já modelados/importados de fonte oficial.
 * Pergunta fora do conjunto: responde o que sabe responder. Sem dado:
 * lacuna honesta (ausência de registro ≠ fato contrário).
 */

export type Intencao =
  | "votacao_proposicao"
  | "contratos_localidade"
  | "imposto_funcao"
  | "supersalarios"
  | "empresa_contratada"
  | "fora_de_escopo";

export interface PerguntaInterpretada {
  intencao: Intencao;
  proposicao: { tipo: string; numero: number; ano: number } | null;
  posicao: "a_favor" | "contra" | "abstencao" | "ausente" | null;
  /** Termo de localidade como escrito; quem resolve é o loader (pode ser ambíguo). */
  localidadeTermo: string | null;
  ano: number | null;
  cnpj: string | null;
}

export const PERGUNTAS_SUPORTADAS = [
  "Quem votou contra/a favor da PEC 26/2026? (qualquer proposição com número/ano)",
  "Quanto São Paulo gastou em contratos? (município ou UF, ano opcional)",
  "Para onde vai meu imposto? (orçamento por função)",
  "Quem ganha acima do teto constitucional? (supersalários publicados)",
  "Quanto a empresa do CNPJ 00.000.000/0001-00 recebeu de contratos?",
] as const;

const RE_PROPOSICAO = /\b(PEC|PLP|PL|MPV|PDL|PDC|REQ|PRC)\s*(?:n[ºo.]?\s*)?(\d{1,6})\s*\/\s*(\d{4})\b/i;
const RE_CNPJ = /\b(\d{2}\.?\d{3}\.?\d{3}\/?\d{4}-?\d{2})\b/;
const RE_ANO = /\b(?:em|de|no ano de)\s+(20\d{2})\b/;

export function interpretarPergunta(perguntaBruta: string): PerguntaInterpretada {
  const pergunta = perguntaBruta.trim().slice(0, 300);
  const texto = normalizarTexto(pergunta);
  const base: PerguntaInterpretada = {
    intencao: "fora_de_escopo",
    proposicao: null,
    posicao: null,
    localidadeTermo: null,
    ano: null,
    cnpj: null,
  };
  const anoMatch = texto.match(RE_ANO);
  if (anoMatch) base.ano = Number(anoMatch[1]);

  const prop = pergunta.match(RE_PROPOSICAO);
  if (prop && /\b(votou|votaram|voto|votos|votacao)\b/.test(texto)) {
    base.intencao = "votacao_proposicao";
    base.proposicao = { tipo: prop[1].toUpperCase(), numero: Number(prop[2]), ano: Number(prop[3]) };
    base.ano = null; // ano da proposição não é filtro de período
    if (/\bcontra\b/.test(texto)) base.posicao = "contra";
    else if (/\ba favor\b|\bfavoravel/.test(texto)) base.posicao = "a_favor";
    else if (/\babsten/.test(texto)) base.posicao = "abstencao";
    else if (/\bausent/.test(texto)) base.posicao = "ausente";
    return base;
  }

  const cnpj = pergunta.match(RE_CNPJ);
  if (cnpj && /\b(empresa|contrat|recebeu|cnpj|fornecedor)\b/.test(texto)) {
    base.intencao = "empresa_contratada";
    base.cnpj = cnpj[1].replace(/\D/g, "");
    return base;
  }

  if (/\b(acima do teto|supersalar|teto constitucional|teto remuneratorio)\b/.test(texto)) {
    base.intencao = "supersalarios";
    return base;
  }

  if (/\b(para onde vai|meu imposto|orcamento por funcao|gasto por funcao)\b/.test(texto)) {
    base.intencao = "imposto_funcao";
    return base;
  }

  // "quanto <localidade> gastou/pagou em contratos" | "contratos de <localidade>"
  const contratos =
    pergunta.match(/quanto\s+(.+?)\s+(?:gastou|pagou|contratou)\b/i) ??
    pergunta.match(/contratos?\s+(?:de|do|da|em)\s+(.+?)(?:\s+em\s+20\d{2})?\s*\??$/i);
  if (contratos && /\bcontrat/.test(texto)) {
    base.intencao = "contratos_localidade";
    base.localidadeTermo = contratos[1].replace(/\?+$/, "").trim();
    return base;
  }

  return base;
}

export interface VotoRegistro {
  nome: string;
  voto: "a_favor" | "contra" | "abstencao" | "ausente" | "outro";
  casa: "camara" | "senado";
  dataVotacao: string | null;
  fonteUrl: string;
}

export interface ContratosLocalidadeResultado {
  /** null quando o termo é ambíguo ou não resolvido — nunca chuta a cidade. */
  localidadeResolvida: string | null;
  candidatosAmbiguos: string[];
  totalCents: number | null;
  contratos: number;
  periodo: string | null;
  cobertura: string | null;
  fonte: string;
  fonteUrl: string | null;
}

export interface BuscaLoaders {
  carregarVotos?: (p: { tipo: string; numero: number; ano: number }) => Promise<VotoRegistro[]>;
  carregarContratosLocalidade?: (termo: string, ano: number | null) => Promise<ContratosLocalidadeResultado>;
  /** Delegados aos itens 3/4/5 pela rota; aqui só o resumo estruturado. */
  responderImposto?: (ano: number | null) => Promise<Envelope<unknown>>;
  responderSupersalarios?: () => Promise<Envelope<unknown>>;
  responderEmpresa?: (cnpj: string) => Promise<Envelope<unknown>>;
}

export interface RespostaBusca {
  pergunta: string;
  interpretacao: PerguntaInterpretada;
  perguntasSuportadas: readonly string[];
  resultado: unknown;
}

export async function responderPergunta(
  pergunta: string,
  loaders: BuscaLoaders = {},
): Promise<Envelope<RespostaBusca>> {
  const interpretacao = interpretarPergunta(pergunta);
  const envelope = (
    status: Envelope<RespostaBusca>["status"],
    fonte: string,
    fonteUrl: string | null,
    periodo: string | null,
    limitacoes: string[],
    lacunas: string[],
    resultado: unknown,
  ): Envelope<RespostaBusca> => ({
    status, fonte, fonteUrl, periodo, limitacoes, lacunas,
    dados: { pergunta, interpretacao, perguntasSuportadas: PERGUNTAS_SUPORTADAS, resultado },
  });

  switch (interpretacao.intencao) {
    case "fora_de_escopo":
      return envelope("lacuna", "Busca determinística (sem IA)", null, null,
        ["A busca reconhece apenas os padrões listados; ela não interpreta texto livre nem gera resposta."],
        ["Pergunta fora do escopo suportado. Veja perguntasSuportadas."], null);

    case "votacao_proposicao": {
      const p = interpretacao.proposicao!;
      const rotulo = `${p.tipo} ${p.numero}/${p.ano}`;
      if (!loaders.carregarVotos)
        return envelope("lacuna", "Câmara/Senado — votações nominais oficiais", null, null, [],
          [`Loader de votos nominais não ligado; não é possível dizer quem votou na ${rotulo}.`], null);
      const votos = await loaders.carregarVotos(p);
      if (!votos.length)
        return envelope("lacuna", "Câmara/Senado — votações nominais oficiais", null, null,
          ["Votação simbólica não gera voto nominal individual."],
          [`Nenhum voto nominal importado para a ${rotulo}. Isso NÃO significa que ninguém votou contra/a favor.`],
          { proposicao: rotulo, votos: [] });
      const filtrados = interpretacao.posicao
        ? votos.filter((v) => v.voto === interpretacao.posicao)
        : votos;
      const datas = votos.map((v) => v.dataVotacao).filter(Boolean).sort();
      return envelope("ok", "Câmara/Senado — votações nominais oficiais", votos[0].fonteUrl,
        datas.length ? `${datas[0]} a ${datas[datas.length - 1]}` : null,
        ["Só votações nominais importadas; pode haver mais de uma votação da mesma matéria (turnos/destaques) — confira a data de cada registro."],
        [], { proposicao: rotulo, posicao: interpretacao.posicao, totalVotosImportados: votos.length, votos: filtrados });
    }

    case "contratos_localidade": {
      if (!loaders.carregarContratosLocalidade)
        return envelope("lacuna", "PNCP — contratos públicos", null, null, [],
          ["Loader de contratos por localidade não ligado (public_contracts/PNCP)."], null);
      const r = await loaders.carregarContratosLocalidade(interpretacao.localidadeTermo!, interpretacao.ano);
      if (!r.localidadeResolvida)
        return envelope("parcial", r.fonte, r.fonteUrl, r.periodo, [],
          [`Localidade "${interpretacao.localidadeTermo}" não resolvida de forma única; nenhum total foi calculado.`,
           ...(r.candidatosAmbiguos.length ? [`Candidatos: ${r.candidatosAmbiguos.join("; ")}.`] : [])],
          r);
      if (r.totalCents === null)
        return envelope("lacuna", r.fonte, r.fonteUrl, r.periodo, [],
          [`Sem contratos importados para ${r.localidadeResolvida} no período; total desconhecido, não zero.`], r);
      return envelope(r.cobertura ? "parcial" : "ok", r.fonte, r.fonteUrl, r.periodo,
        ["Total é a soma do valor global dos contratos importados, não o valor efetivamente pago.",
         ...(r.cobertura ? [`Cobertura: ${r.cobertura}`] : [])],
        [], r);
    }

    case "imposto_funcao":
    case "supersalarios":
    case "empresa_contratada": {
      const delegado =
        interpretacao.intencao === "imposto_funcao"
          ? loaders.responderImposto && (() => loaders.responderImposto!(interpretacao.ano))
          : interpretacao.intencao === "supersalarios"
            ? loaders.responderSupersalarios
            : loaders.responderEmpresa && (() => loaders.responderEmpresa!(interpretacao.cnpj!));
      if (!delegado)
        return envelope("lacuna", "Fonte oficial do item correspondente", null, null, [],
          ["Loader do item correspondente não ligado pelo coordenador."], null);
      const sub = await delegado();
      return envelope(sub.status, sub.fonte, sub.fonteUrl, sub.periodo, sub.limitacoes, sub.lacunas, sub.dados);
    }
  }
}
