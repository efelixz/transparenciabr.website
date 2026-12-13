/**
 * Lista 3, item 18 — Vacinação: calendário oficial e campanhas.
 *
 * Regras de calendário, campanhas e postos só entram com fonte oficial
 * (Ministério da Saúde/PNI, secretarias em domínio oficial) e data de
 * coleta. Nenhuma regra é semeada aqui: sem coleta, lacuna explícita.
 *
 * Guardas de código:
 * - idade informada sem regra oficial coletada que a cubra => lacuna
 *   ("não significa que não haja vacina devida"), nunca uma recomendação
 *   inventada nem um "está tudo em dia";
 * - campanha vencida é rotulada e separada das vigentes; campanha futura
 *   também não é apresentada como vigente;
 * - posto só com fonte oficial do município/secretaria; sem posto
 *   coletado, lacuna — nunca endereço de outra cidade;
 * - aviso fixo: orientação informativa, não substitui profissional de
 *   saúde nem a caderneta de vacinação.
 */
import type { RequestHandler } from "express";
import {
  dataIsoValida,
  parseDataBr,
  parseNumeroBr,
  problemasDaFonte,
  textoLimpo,
  type FonteOficial,
  type Lacuna,
} from "../../rodada3/fonte";
import { hojeIso, linhasCsv } from "./csv";

export const AVISO_VACINACAO =
  "Informação geral a partir de fonte oficial. Não substitui a orientação de profissional de saúde nem a caderneta de vacinação: em caso de dúvida, atraso ou condição de saúde específica, procure a unidade de saúde.";

export type RegraCalendarioVacinal = {
  vacina: string;
  doseDescricao: string;
  /** Faixa etária da regra oficial, em meses completos. */
  idadeMinMeses: number;
  /** Ausente = fonte não declara teto para esta regra. */
  idadeMaxMeses?: number;
  publicoDescricao?: string;
  fonte: FonteOficial;
};

export type CampanhaVacinacao = {
  nome: string;
  publicoDescricao: string;
  inicioEm: string;
  fimEm: string;
  fonte: FonteOficial;
};

export type PostoVacinacao = {
  nome: string;
  codigoIbge: string;
  municipioNome: string;
  uf: string;
  enderecoPublicado?: string;
  fonte: FonteOficial;
};

export type SituacaoCampanha = "vigente" | "encerrada" | "futura";

export function validarRegraVacinal(r: RegraCalendarioVacinal): string[] {
  const p = problemasDaFonte(r.fonte);
  if (!r.vacina?.trim()) p.push("regra sem nome da vacina");
  if (!r.doseDescricao?.trim()) p.push("regra sem descrição da dose");
  if (!Number.isInteger(r.idadeMinMeses) || r.idadeMinMeses < 0 || r.idadeMinMeses > 120 * 12) {
    p.push("idade mínima inválida (meses inteiros)");
  }
  if (
    r.idadeMaxMeses !== undefined &&
    (!Number.isInteger(r.idadeMaxMeses) || r.idadeMaxMeses < r.idadeMinMeses || r.idadeMaxMeses > 120 * 12)
  ) {
    p.push("idade máxima inválida ou menor que a mínima");
  }
  return p;
}

export function validarCampanha(c: CampanhaVacinacao): string[] {
  const p = problemasDaFonte(c.fonte);
  if (!c.nome?.trim()) p.push("campanha sem nome");
  if (!c.publicoDescricao?.trim()) p.push("campanha sem público descrito na fonte");
  if (!dataIsoValida(c.inicioEm) || !dataIsoValida(c.fimEm)) {
    p.push("campanha sem período ISO válido (início e fim obrigatórios)");
  } else if (c.inicioEm > c.fimEm) {
    p.push("campanha com início depois do fim");
  }
  return p;
}

export function validarPosto(posto: PostoVacinacao): string[] {
  const p = problemasDaFonte(posto.fonte);
  if (!posto.nome?.trim()) p.push("posto sem nome");
  if (!/^\d{7}$/.test(posto.codigoIbge ?? "")) p.push("código IBGE deve ter 7 dígitos");
  if (!posto.municipioNome?.trim()) p.push("posto sem nome do município");
  if (!/^[A-Z]{2}$/.test(posto.uf ?? "")) p.push("UF inválida");
  return p;
}

export function situacaoCampanha(c: CampanhaVacinacao, hoje: string): SituacaoCampanha {
  if (hoje < c.inicioEm) return "futura";
  if (hoje > c.fimEm) return "encerrada";
  return "vigente";
}

export type DadosVacinacao = {
  regras: RegraCalendarioVacinal[];
  campanhas: CampanhaVacinacao[];
  postos: PostoVacinacao[];
};

export type VacinacaoMontada = {
  idadeMesesConsultada: number | null;
  /** Regras coletadas cuja faixa cobre a idade consultada (null sem idade). */
  regrasParaIdade: RegraCalendarioVacinal[] | null;
  calendarioColetado: RegraCalendarioVacinal[];
  campanhasVigentes: CampanhaVacinacao[];
  campanhasFuturas: CampanhaVacinacao[];
  campanhasEncerradas: CampanhaVacinacao[];
  postos: PostoVacinacao[];
  lacunas: Lacuna[];
  descartadosInvalidos: number;
  referenciaEm: string;
  aviso: string;
};

export function montarVacinacao(
  dados: DadosVacinacao,
  consulta: { idadeMeses?: number; codigoIbge?: string; uf?: string } = {},
  hoje: string = hojeIso(),
): VacinacaoMontada {
  const regras = dados.regras.filter((r) => validarRegraVacinal(r).length === 0);
  const campanhas = dados.campanhas.filter((c) => validarCampanha(c).length === 0);
  const postosValidos = dados.postos.filter((p) => validarPosto(p).length === 0);
  const descartadosInvalidos =
    dados.regras.length - regras.length +
    (dados.campanhas.length - campanhas.length) +
    (dados.postos.length - postosValidos.length);

  const idade =
    consulta.idadeMeses !== undefined &&
    Number.isInteger(consulta.idadeMeses) &&
    consulta.idadeMeses >= 0 &&
    consulta.idadeMeses <= 120 * 12
      ? consulta.idadeMeses
      : null;
  const regrasParaIdade =
    idade === null
      ? null
      : regras.filter((r) => idade >= r.idadeMinMeses && (r.idadeMaxMeses === undefined || idade <= r.idadeMaxMeses));

  const postos = postosValidos
    .filter(
      (p) =>
        (!consulta.codigoIbge || p.codigoIbge === consulta.codigoIbge) &&
        (!consulta.uf || p.uf === consulta.uf.toUpperCase()),
    )
    .sort((a, b) => a.nome.localeCompare(b.nome));

  const lacunas: Lacuna[] = [];
  if (regras.length === 0) {
    lacunas.push({
      status: "sem-dado",
      motivo: "O calendário oficial de vacinação ainda não foi coletado aqui; nenhuma regra é exibida sem fonte oficial.",
    });
  } else if (idade !== null && regrasParaIdade !== null && regrasParaIdade.length === 0) {
    lacunas.push({
      status: "sem-dado",
      motivo: `Nenhuma regra oficial coletada cobre a idade de ${idade} meses. Isso não significa que não haja vacina devida nessa idade — confira a caderneta e a unidade de saúde.`,
    });
  }
  if (consulta.idadeMeses !== undefined && idade === null) {
    lacunas.push({
      status: "indisponivel",
      motivo: "Idade consultada inválida (informe meses completos, de 0 a 1440). Nenhuma regra foi selecionada.",
    });
  }
  if (campanhas.length === 0) {
    lacunas.push({
      status: "sem-dado",
      motivo: "Nenhuma campanha de vacinação de fonte oficial foi coletada aqui ainda — ausência de coleta não é ausência de campanha.",
    });
  }
  if ((consulta.codigoIbge || consulta.uf) && postos.length === 0) {
    lacunas.push({
      status: "sem-dado",
      motivo:
        "Nenhum posto de vacinação de fonte oficial foi coletado para este recorte ainda. Não exibimos posto de outra cidade como se fosse daqui.",
    });
  }

  const porSituacao = (s: SituacaoCampanha) =>
    campanhas.filter((c) => situacaoCampanha(c, hoje) === s).sort((a, b) => a.inicioEm.localeCompare(b.inicioEm));

  return {
    idadeMesesConsultada: idade,
    regrasParaIdade,
    calendarioColetado: [...regras].sort((a, b) => a.idadeMinMeses - b.idadeMinMeses || a.vacina.localeCompare(b.vacina)),
    campanhasVigentes: porSituacao("vigente"),
    campanhasFuturas: porSituacao("futura"),
    campanhasEncerradas: porSituacao("encerrada"),
    postos,
    lacunas,
    descartadosInvalidos,
    referenciaEm: hoje,
    aviso: AVISO_VACINACAO,
  };
}

/** CSV de regras: vacina; dose; idade_min_meses; idade_max_meses; publico. */
export function parseRegrasVacinaisCsv(
  csv: string,
  fonte: FonteOficial,
): { regras: RegraCalendarioVacinal[]; rejeitados: number } {
  const regras: RegraCalendarioVacinal[] = [];
  let rejeitados = 0;
  for (const linha of linhasCsv(csv)) {
    const min = parseNumeroBr(linha.idade_min_meses);
    const max = linha.idade_max_meses ? parseNumeroBr(linha.idade_max_meses) : null;
    const regra: RegraCalendarioVacinal = {
      vacina: textoLimpo(linha.vacina) ?? "",
      doseDescricao: textoLimpo(linha.dose ?? linha.dose_descricao) ?? "",
      idadeMinMeses: min ?? -1,
      ...(max !== null ? { idadeMaxMeses: max } : {}),
      ...(textoLimpo(linha.publico) ? { publicoDescricao: textoLimpo(linha.publico)! } : {}),
      fonte,
    };
    if (validarRegraVacinal(regra).length === 0) regras.push(regra);
    else rejeitados += 1;
  }
  return { regras, rejeitados };
}

/** CSV de campanhas: nome; publico; inicio; fim. */
export function parseCampanhasCsv(
  csv: string,
  fonte: FonteOficial,
): { campanhas: CampanhaVacinacao[]; rejeitados: number } {
  const campanhas: CampanhaVacinacao[] = [];
  let rejeitados = 0;
  for (const linha of linhasCsv(csv)) {
    const campanha: CampanhaVacinacao = {
      nome: textoLimpo(linha.nome) ?? "",
      publicoDescricao: textoLimpo(linha.publico) ?? "",
      inicioEm: parseDataBr(linha.inicio) ?? "",
      fimEm: parseDataBr(linha.fim) ?? "",
      fonte,
    };
    if (validarCampanha(campanha).length === 0) campanhas.push(campanha);
    else rejeitados += 1;
  }
  return { campanhas, rejeitados };
}

export function createVacinacaoHandler(
  carregar: () => DadosVacinacao | Promise<DadosVacinacao>,
  hoje: () => string = () => hojeIso(),
): RequestHandler {
  return async (req, res, next) => {
    try {
      const idadeBruta = typeof req.query.idade_meses === "string" ? Number(req.query.idade_meses) : undefined;
      res.json(
        montarVacinacao(
          await carregar(),
          {
            idadeMeses: idadeBruta,
            codigoIbge: typeof req.query.ibge === "string" ? req.query.ibge : undefined,
            uf: typeof req.query.uf === "string" ? req.query.uf : undefined,
          },
          hoje(),
        ),
      );
    } catch (error) {
      next(error);
    }
  };
}
