/**
 * Lista 3, item 19 — Coleta de lixo e reciclagem por município.
 *
 * Dias, horários e ecopontos só entram com fonte oficial da prefeitura
 * (domínio oficial + data de coleta, via server/rodada3/fonte.ts).
 * Nenhum horário é semeado aqui.
 *
 * Guardas de código (o erro clássico é copiar a cidade vizinha):
 * - a montagem exige o código IBGE do município e filtra por igualdade
 *   exata: registro de outra cidade NUNCA aparece como resposta;
 * - sem IBGE informado, nenhum horário é exibido (lacuna pedindo a
 *   cidade) em vez de misturar municípios;
 * - cidade sem coleta oficial => lacuna nomeando a ausência, nunca o
 *   horário de outra cidade nem um padrão presumido;
 * - horário ausente na fonte => registro sem horário + lacuna de
 *   horário; dia da semana fora do enum é rejeitado;
 * - ecoponto exige endereço publicado oficialmente.
 */
import type { RequestHandler } from "express";
import {
  problemasDaFonte,
  textoLimpo,
  type FonteOficial,
  type Lacuna,
} from "../../rodada3/fonte";
import { linhasCsv } from "./csv";

export type DiaSemana = "seg" | "ter" | "qua" | "qui" | "sex" | "sab" | "dom";
export const DIAS_SEMANA: DiaSemana[] = ["seg", "ter", "qua", "qui", "sex", "sab", "dom"];
export const ROTULO_DIA: Record<DiaSemana, string> = {
  seg: "segunda-feira",
  ter: "terça-feira",
  qua: "quarta-feira",
  qui: "quinta-feira",
  sex: "sexta-feira",
  sab: "sábado",
  dom: "domingo",
};

export type TipoColeta = "domiciliar" | "seletiva-reciclagem" | "ecoponto" | "volumosos-entulho";

export type RegistroColeta = {
  tipo: TipoColeta;
  codigoIbge: string;
  municipioNome: string;
  uf: string;
  /** Bairro/região atendida, como publicado; ausente = fonte não detalha. */
  bairroOuRegiao?: string;
  dias: DiaSemana[];
  /** "HH:MM" como publicado; ausente = fonte não declara horário. */
  horarioInicio?: string;
  horarioFim?: string;
  /** Obrigatório para ecoponto (endereço publicado oficialmente). */
  enderecoPublicado?: string;
  observacaoNaFonte?: string;
  fonte: FonteOficial;
};

const HORA = /^([01]\d|2[0-3]):[0-5]\d$/;

export function validarRegistroColeta(r: RegistroColeta): string[] {
  const p = problemasDaFonte(r.fonte);
  if (!["domiciliar", "seletiva-reciclagem", "ecoponto", "volumosos-entulho"].includes(r.tipo)) {
    p.push("tipo de coleta inválido");
  }
  if (!/^\d{7}$/.test(r.codigoIbge ?? "")) p.push("código IBGE deve ter 7 dígitos");
  if (!r.municipioNome?.trim()) p.push("registro sem nome do município");
  if (!/^[A-Z]{2}$/.test(r.uf ?? "")) p.push("UF inválida");
  if (!Array.isArray(r.dias) || r.dias.length === 0) {
    p.push("registro sem dias publicados na fonte");
  } else if (r.dias.some((d) => !DIAS_SEMANA.includes(d))) {
    p.push("dia da semana fora do conjunto válido (seg..dom)");
  }
  if (r.horarioInicio !== undefined && !HORA.test(r.horarioInicio)) p.push("horário de início inválido (HH:MM)");
  if (r.horarioFim !== undefined && !HORA.test(r.horarioFim)) p.push("horário de fim inválido (HH:MM)");
  if (r.tipo === "ecoponto" && !r.enderecoPublicado?.trim()) {
    p.push("ecoponto sem endereço publicado oficialmente");
  }
  return p;
}

export type ColetaMunicipio = {
  codigoIbge: string | null;
  municipioNome: string | null;
  registros: RegistroColeta[];
  lacunas: Lacuna[];
  descartadosInvalidos: number;
  nota: string;
};

export function montarColeta(
  registros: RegistroColeta[],
  consulta: { codigoIbge?: string; municipioNome?: string } = {},
): ColetaMunicipio {
  const validos = registros.filter((r) => validarRegistroColeta(r).length === 0);
  const descartadosInvalidos = registros.length - validos.length;
  const nota =
    "Dias e horários são os publicados pela prefeitura na fonte indicada, com data de coleta. Feriado, obra e mudança de rota podem alterar a coleta: confirme no canal oficial da prefeitura.";

  if (!consulta.codigoIbge || !/^\d{7}$/.test(consulta.codigoIbge)) {
    return {
      codigoIbge: null,
      municipioNome: consulta.municipioNome ?? null,
      registros: [],
      lacunas: [
        {
          status: "indisponivel",
          motivo:
            "Informe o município (código IBGE) para ver a coleta. Horário de coleta é municipal: não exibimos o de outra cidade nem misturamos cidades.",
        },
      ],
      descartadosInvalidos,
      nota,
    };
  }

  // Igualdade exata de IBGE: registro de outra cidade nunca entra aqui.
  const daCidade = validos
    .filter((r) => r.codigoIbge === consulta.codigoIbge)
    .sort((a, b) => a.tipo.localeCompare(b.tipo) || (a.bairroOuRegiao ?? "").localeCompare(b.bairroOuRegiao ?? ""));

  const lacunas: Lacuna[] = [];
  if (daCidade.length === 0) {
    lacunas.push({
      status: "sem-dado",
      motivo: `Nenhum dado oficial de coleta foi coletado para ${consulta.municipioNome ?? "este município"} (IBGE ${consulta.codigoIbge}) ainda. Não copiamos dias/horários de outra cidade: consulte o canal oficial da prefeitura.`,
    });
  } else {
    const tipos: TipoColeta[] = ["domiciliar", "seletiva-reciclagem", "ecoponto"];
    for (const tipo of tipos) {
      if (!daCidade.some((r) => r.tipo === tipo)) {
        lacunas.push({
          status: "sem-dado",
          motivo: `Sem dado oficial coletado de ${tipo === "ecoponto" ? "ecopontos" : tipo === "seletiva-reciclagem" ? "coleta seletiva/reciclagem" : "coleta domiciliar"} para este município ainda. Ausência de coleta aqui não prova que o serviço não exista.`,
        });
      }
    }
    if (daCidade.some((r) => r.horarioInicio === undefined)) {
      lacunas.push({
        status: "sem-dado",
        motivo: "Parte dos registros não declara horário na fonte oficial: exibimos só os dias publicados, sem presumir horário.",
      });
    }
  }

  return {
    codigoIbge: consulta.codigoIbge,
    municipioNome: daCidade[0]?.municipioNome ?? consulta.municipioNome ?? null,
    registros: daCidade,
    lacunas,
    descartadosInvalidos,
    nota,
  };
}

function parseDias(bruto: string): DiaSemana[] {
  const mapa: Record<string, DiaSemana> = {
    seg: "seg", segunda: "seg", ter: "ter", terca: "ter", qua: "qua", quarta: "qua",
    qui: "qui", quinta: "qui", sex: "sex", sexta: "sex", sab: "sab", sabado: "sab",
    dom: "dom", domingo: "dom",
  };
  return bruto
    .split(/[/|,\s]+/)
    .map((d) => d.normalize("NFD").replace(/[̀-ͯ]/g, "").toLowerCase().trim())
    .filter(Boolean)
    .map((d) => mapa[d] ?? (d as DiaSemana));
}

/**
 * CSV de exportação oficial da prefeitura já coletada. Colunas: tipo;
 * ibge; municipio; uf; bairro; dias (ex.: seg/qua/sex); horario_inicio;
 * horario_fim; endereco; observacao. Linha inválida é rejeitada e contada.
 */
export function parseColetaCsv(
  csv: string,
  fonte: FonteOficial,
): { registros: RegistroColeta[]; rejeitados: number } {
  const registros: RegistroColeta[] = [];
  let rejeitados = 0;
  for (const linha of linhasCsv(csv)) {
    const registro: RegistroColeta = {
      tipo: (linha.tipo ?? "").trim().toLowerCase() as TipoColeta,
      codigoIbge: (linha.ibge ?? linha.codigo_ibge ?? "").trim(),
      municipioNome: textoLimpo(linha.municipio) ?? "",
      uf: (linha.uf ?? "").trim().toUpperCase(),
      ...(textoLimpo(linha.bairro ?? linha.bairro_ou_regiao)
        ? { bairroOuRegiao: textoLimpo(linha.bairro ?? linha.bairro_ou_regiao)! }
        : {}),
      dias: parseDias(linha.dias ?? ""),
      ...(linha.horario_inicio?.trim() ? { horarioInicio: linha.horario_inicio.trim() } : {}),
      ...(linha.horario_fim?.trim() ? { horarioFim: linha.horario_fim.trim() } : {}),
      ...(textoLimpo(linha.endereco) ? { enderecoPublicado: textoLimpo(linha.endereco)! } : {}),
      ...(textoLimpo(linha.observacao) ? { observacaoNaFonte: textoLimpo(linha.observacao)! } : {}),
      fonte,
    };
    if (validarRegistroColeta(registro).length === 0) registros.push(registro);
    else rejeitados += 1;
  }
  return { registros, rejeitados };
}

export function createColetaLixoHandler(
  carregar: () => RegistroColeta[] | Promise<RegistroColeta[]>,
): RequestHandler {
  return async (req, res, next) => {
    try {
      res.json(
        montarColeta(await carregar(), {
          codigoIbge: typeof req.query.ibge === "string" ? req.query.ibge : undefined,
          municipioNome: typeof req.query.municipio === "string" ? req.query.municipio : undefined,
        }),
      );
    } catch (error) {
      next(error);
    }
  };
}
