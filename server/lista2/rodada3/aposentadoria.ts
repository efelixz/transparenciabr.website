/**
 * Item 11 — Simulador de aposentadoria (RGPS/INSS), só requisitos.
 *
 * Regras parametrizadas da EC 103/2019, conferidas na página do INSS
 * "Regras de transição mudam os requisitos para aposentadoria em 2026"
 * (gov.br/inss, coletado em 2026-12-12): em 2026, pontos 93 (mulher) /
 * 103 (homem) com 30/35 anos; idade mínima progressiva 59,5 / 64,5 anos com
 * 30/35 anos; pedágio 50% (quem faltava ≤2 anos em nov/2019, sem idade
 * mínima) e 100% (idade 57/60); regra geral 62+15 (mulher) e 65+20 (homem).
 * As fórmulas abaixo reproduzem o cronograma da EC (arts. 15–20), não uma
 * tabela digitada ano a ano: pontos 86/96 em 2019 +1/ano até 100/105;
 * idade progressiva 56/61 em 2019 +0,5/ano até 62/65.
 *
 * Limites duros: NÃO estima valor do benefício, NÃO promete concessão (quem
 * decide é o INSS, com CNIS/carência), NÃO cobre rural, professor, especial,
 * PcD nem RPPS — esses casos viram lacuna orientada, nunca aproximação.
 * Entradas mínimas e não sensíveis: sexo da regra, idade, anos de
 * contribuição e (opcional, só p/ pedágios) anos contribuídos até 13/11/2019.
 * Nada é persistido por este módulo.
 */
import type { FonteIdentificada, Lacuna } from "./fonte";

export const FONTE_APOSENTADORIA: FonteIdentificada = {
  nome: "INSS — Regras de transição mudam os requisitos para aposentadoria em 2026 (EC 103/2019)",
  url: "https://www.gov.br/inss/pt-br/noticias/noticias/regras-de-transicao-mudam-os-requisitos-para-aposentadoria-em-2026",
  coletadoEm: "2026-12-12",
  natureza: "oficial",
};

export type SexoRegra = "mulher" | "homem";
export type EntradaSimulacao = {
  sexo: SexoRegra;
  idadeAnos: number;
  anosContribuicao: number;
  /** Filiado ao RGPS até 13/11/2019 (habilita transições). */
  filiadoAntesDaReforma: boolean;
  /** Anos de contribuição em 13/11/2019; sem ele, pedágios = não calculado. */
  anosContribuicaoEm2019?: number;
  anoReferencia?: number;
};

export type Cenario = {
  regra: "geral" | "transicao-idade" | "pontos" | "idade-progressiva" | "pedagio-50" | "pedagio-100";
  rotulo: string;
  /** null = não calculado por falta de entrada (ver lacuna). */
  atendeAgora: boolean | null;
  requisitos: { idadeMinimaAnos: number | null; contribuicaoMinimaAnos: number; pontosMinimos: number | null };
  faltam: { idadeAnos: number; contribuicaoAnos: number; pontos: number } | null;
  lacuna?: Lacuna;
};

export type ResultadoSimulacao = {
  status: "simulacao";
  anoReferencia: number;
  cenarios: Cenario[];
  premissas: string[];
  limitacoes: string[];
  fonte: FonteIdentificada;
  aviso: string;
};

const META_CONTRIB = { mulher: 30, homem: 35 } as const;
export const pontosExigidos = (ano: number, sexo: SexoRegra) =>
  Math.min(sexo === "mulher" ? 100 : 105, (sexo === "mulher" ? 86 : 96) + Math.max(0, ano - 2019));
export const idadeProgressivaExigida = (ano: number, sexo: SexoRegra) =>
  Math.min(sexo === "mulher" ? 62 : 65, (sexo === "mulher" ? 56 : 61) + 0.5 * Math.max(0, ano - 2019));

export function validarEntrada(e: Partial<EntradaSimulacao>): string[] {
  const p: string[] = [];
  if (e.sexo !== "mulher" && e.sexo !== "homem") p.push("sexo da regra deve ser mulher|homem");
  if (!Number.isFinite(e.idadeAnos) || (e.idadeAnos as number) < 16 || (e.idadeAnos as number) > 110) p.push("idadeAnos fora de 16–110");
  if (!Number.isFinite(e.anosContribuicao) || (e.anosContribuicao as number) < 0 || (e.anosContribuicao as number) > 70) p.push("anosContribuicao fora de 0–70");
  if (typeof e.filiadoAntesDaReforma !== "boolean") p.push("filiadoAntesDaReforma é obrigatório (habilita ou não as transições)");
  if (e.anosContribuicaoEm2019 !== undefined &&
      (!Number.isFinite(e.anosContribuicaoEm2019) || e.anosContribuicaoEm2019 < 0 ||
       (Number.isFinite(e.anosContribuicao) && e.anosContribuicaoEm2019 > (e.anosContribuicao as number))))
    p.push("anosContribuicaoEm2019 inválido ou maior que a contribuição total");
  if (e.anoReferencia !== undefined && (!Number.isInteger(e.anoReferencia) || e.anoReferencia < 2019 || e.anoReferencia > 2100))
    p.push("anoReferencia fora de 2019–2100");
  return p;
}

const arred = (n: number) => Math.round(n * 100) / 100;
function cenario(e: EntradaSimulacao, regra: Cenario["regra"], rotulo: string,
                 idadeMin: number | null, contribMin: number, pontosMin: number | null): Cenario {
  const faltam = {
    idadeAnos: arred(Math.max(0, (idadeMin ?? 0) - e.idadeAnos)),
    contribuicaoAnos: arred(Math.max(0, contribMin - e.anosContribuicao)),
    pontos: arred(Math.max(0, (pontosMin ?? 0) - (e.idadeAnos + e.anosContribuicao))),
  };
  return { regra, rotulo, atendeAgora: faltam.idadeAnos === 0 && faltam.contribuicaoAnos === 0 && faltam.pontos === 0,
           requisitos: { idadeMinimaAnos: idadeMin, contribuicaoMinimaAnos: contribMin, pontosMinimos: pontosMin }, faltam };
}

export function simularAposentadoria(e: EntradaSimulacao): ResultadoSimulacao {
  const problemas = validarEntrada(e);
  if (problemas.length) throw new Error(`Entrada inválida: ${problemas.join("; ")}`);
  const ano = e.anoReferencia ?? 2026;
  const meta = META_CONTRIB[e.sexo];
  const cenarios: Cenario[] = [
    cenario(e, "geral", "Regra geral (idade)", e.sexo === "mulher" ? 62 : 65,
            e.sexo === "mulher" ? 15 : 20, null),
  ];
  if (e.filiadoAntesDaReforma) {
    cenarios.push(
      cenario(e, "transicao-idade", "Transição por idade (art. 18)", e.sexo === "mulher" ? 62 : 65, 15, null),
      cenario(e, "pontos", `Pontos (art. 15) em ${ano}`, null, meta, pontosExigidos(ano, e.sexo)),
      cenario(e, "idade-progressiva", `Idade mínima progressiva (art. 16) em ${ano}`, idadeProgressivaExigida(ano, e.sexo), meta, null),
    );
    for (const [regra, rotulo, fator, idadeMin] of [
      ["pedagio-50", "Pedágio de 50% (art. 17)", 0.5, null],
      ["pedagio-100", "Pedágio de 100% (art. 20)", 1, e.sexo === "mulher" ? 57 : 60],
    ] as const) {
      if (e.anosContribuicaoEm2019 === undefined) {
        cenarios.push({ regra, rotulo, atendeAgora: null, faltam: null,
          requisitos: { idadeMinimaAnos: idadeMin, contribuicaoMinimaAnos: meta, pontosMinimos: null },
          lacuna: { status: "nao-calculado", motivo: "Informe os anos contribuídos até 13/11/2019 para calcular o pedágio; sem esse dado, nada é presumido." } });
        continue;
      }
      const faltava = meta - e.anosContribuicaoEm2019;
      if (faltava <= 0) {
        cenarios.push({ regra, rotulo, atendeAgora: null, faltam: null,
          requisitos: { idadeMinimaAnos: idadeMin, contribuicaoMinimaAnos: meta, pontosMinimos: null },
          lacuna: { status: "nao-calculado", motivo: "Em 13/11/2019 o tempo já estava completo: pode haver direito adquirido (art. 3º), que esta simulação não avalia — confira no Meu INSS." } });
      } else if (regra === "pedagio-50" && faltava > 2) {
        cenarios.push({ regra, rotulo, atendeAgora: false, faltam: null,
          requisitos: { idadeMinimaAnos: null, contribuicaoMinimaAnos: meta, pontosMinimos: null },
          lacuna: { status: "sem-dado", motivo: `Pedágio de 50% só vale para quem estava a até 2 anos do tempo em 13/11/2019; faltavam ${arred(faltava)} anos.` } });
      } else {
        cenarios.push(cenario(e, regra, rotulo, idadeMin, arred(meta + fator * faltava), null));
      }
    }
  }
  return {
    status: "simulacao", anoReferencia: ano, cenarios, fonte: FONTE_APOSENTADORIA,
    aviso: "Simulação de requisitos, sem promessa de concessão: quem decide é o INSS, com o CNIS e a carência. Valor do benefício não é estimado aqui.",
    premissas: [
      `Ano de referência ${ano}; idade e contribuição exatamente como informados (sem meses/dias nem períodos especiais).`,
      e.filiadoAntesDaReforma ? "Filiação ao RGPS até 13/11/2019 declarada: transições incluídas." : "Filiação após 13/11/2019 declarada: só a regra geral se aplica.",
      "Carência de 180 contribuições mensais não é verificada nesta simulação.",
    ],
    limitacoes: [
      "Não cobre aposentadoria rural, de professor, especial, de pessoa com deficiência nem regimes próprios (RPPS) — nesses casos, procure o Meu INSS/INSS.",
      "Tempo especial, averbações, contribuições em atraso e direito adquirido não são avaliados.",
      "Regras futuras podem mudar; o cronograma aplicado é o da EC 103/2019.",
    ],
  };
}
