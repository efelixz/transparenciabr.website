/**
 * Lista 3 · Rodada 3 · Item 11 — Alertas de chuva/enchente (INMET/Defesa Civil).
 *
 * Guardas:
 * - alerta só existe com fonte oficial em domínio .gov.br (INMET, Defesa
 *   Civil nacional/estadual/municipal); notícia ou fonte sem URL é descartada;
 * - área, severidade, início e validade vêm do aviso oficial; validade
 *   ausente vira lacuna e o alerta NUNCA é afirmado como vigente;
 * - alerta vencido é rotulado "expirado" e separado dos vigentes; histórico
 *   é só o que a fonte oficial publicou (nenhum alerta é criado aqui);
 * - nenhum envio externo: este módulo só modela e lista (sem e-mail/push/SMS).
 * - o loader recebe fetch e URL injetados; o endpoint exato do INMET/Defesa
 *   Civil deve ser confirmado em staging (não afirmamos endpoint não verificado).
 */
import { z } from "zod";
import { urlHttpValida, type FonteDocumental } from "../../rodada2/fonte";

export type SeveridadeAlerta = "amarelo" | "laranja" | "vermelho" | "informativo";
export type EstadoAlerta = "vigente" | "expirado" | "ainda_nao_iniciado" | "sem_validade_publicada";

export interface AlertaClima {
  id: string;
  origem: string;
  tipoEvento: string;
  severidade: SeveridadeAlerta;
  areaDescricao: string;
  ufs: string[];
  municipioIbgeIds: number[];
  inicio: string;
  validadeAte: string | null;
  descricaoOficial: string;
  instrucoesOficiais: string[];
  fonte: FonteDocumental;
  lacunas: string[];
}

const fonteSchema = z.object({
  nome: z.string().min(1),
  url: z.string().min(1),
  tipo: z.enum(["oficial", "documento_publico", "noticia"]),
  publicadoEm: z.string().nullable().optional(),
  coletadoEm: z.string().min(1),
});

const alertaSchema = z.object({
  id: z.string().min(1),
  origem: z.string().min(1),
  tipoEvento: z.string().min(1),
  severidade: z.enum(["amarelo", "laranja", "vermelho", "informativo"]),
  areaDescricao: z.string().min(1),
  ufs: z.array(z.string()).default([]),
  municipioIbgeIds: z.array(z.number().int()).default([]),
  inicio: z.string().min(1),
  validadeAte: z.string().nullable().optional(),
  descricaoOficial: z.string().min(1),
  instrucoesOficiais: z.array(z.string()).default([]),
  fonte: fonteSchema,
});

const DATA_HORA_ISO = /^\d{4}-\d{2}-\d{2}T\d{2}:\d{2}(:\d{2})?(Z|[+-]\d{2}:\d{2})$/;

export function dataHoraIsoValida(valor: unknown): valor is string {
  return typeof valor === "string" && DATA_HORA_ISO.test(valor) && !Number.isNaN(Date.parse(valor));
}

function hostGovBr(url: string): boolean {
  try {
    const host = new URL(url).hostname.toLowerCase();
    return host === "gov.br" || host.endsWith(".gov.br");
  } catch {
    return false;
  }
}

/** Erros fatais lançam (alerta descartado); campo ausente vira lacuna. */
export function parseAlertaClima(value: unknown): AlertaClima {
  const record = alertaSchema.parse(value);
  if (record.fonte.tipo !== "oficial" || !urlHttpValida(record.fonte.url) || !hostGovBr(record.fonte.url)) {
    throw new Error("Alerta sem fonte oficial em domínio .gov.br não é exibido");
  }
  if (!dataHoraIsoValida(record.inicio)) throw new Error("Alerta sem início oficial válido não é exibido");
  const lacunas: string[] = [];
  let validadeAte: string | null = null;
  if (record.validadeAte && dataHoraIsoValida(record.validadeAte)) {
    validadeAte = record.validadeAte;
    if (Date.parse(validadeAte) < Date.parse(record.inicio)) {
      throw new Error("Validade do alerta anterior ao início: registro descartado");
    }
  } else {
    lacunas.push("validade não publicada neste aviso: não é possível afirmar que o alerta esteja vigente");
  }
  const ufs = record.ufs.map((uf) => uf.toUpperCase()).filter((uf) => /^[A-Z]{2}$/.test(uf));
  if (!ufs.length && !record.municipioIbgeIds.length) {
    lacunas.push("área sem UF/município estruturado neste aviso: vale a descrição oficial da área");
  }
  if (!record.instrucoesOficiais.length) lacunas.push("instruções oficiais não constam neste aviso");
  return {
    ...record,
    ufs,
    municipioIbgeIds: record.municipioIbgeIds.filter((id) => id >= 1000000 && id <= 9999999),
    validadeAte,
    fonte: { ...record.fonte, publicadoEm: record.fonte.publicadoEm ?? null },
    lacunas,
  };
}

export function estadoAlerta(alerta: AlertaClima, agora: string): EstadoAlerta {
  if (!dataHoraIsoValida(agora)) throw new Error("agora deve ser data-hora ISO com fuso");
  if (!alerta.validadeAte) return "sem_validade_publicada";
  if (Date.parse(agora) < Date.parse(alerta.inicio)) return "ainda_nao_iniciado";
  return Date.parse(agora) <= Date.parse(alerta.validadeAte) ? "vigente" : "expirado";
}

export interface AlertaComEstado extends AlertaClima {
  estado: EstadoAlerta;
  rotulo: string;
}

const ROTULOS: Record<EstadoAlerta, string> = {
  vigente: "Vigente segundo o aviso oficial",
  expirado: "Expirado — validade encerrada no aviso oficial (histórico)",
  ainda_nao_iniciado: "Ainda não iniciado segundo o aviso oficial",
  sem_validade_publicada: "Sem validade publicada — vigência não afirmada",
};

export function listarAlertasClima(
  alertas: AlertaClima[],
  opcoes: { agora: string; uf?: string | null; municipioIbgeId?: number | null },
) {
  const filtrados = alertas.filter((alerta) => {
    if (opcoes.municipioIbgeId != null && alerta.municipioIbgeIds.length) {
      return alerta.municipioIbgeIds.includes(opcoes.municipioIbgeId);
    }
    if (opcoes.uf) return alerta.ufs.includes(opcoes.uf.toUpperCase());
    return true;
  });
  const comEstado: AlertaComEstado[] = filtrados.map((alerta) => {
    const estado = estadoAlerta(alerta, opcoes.agora);
    return { ...alerta, estado, rotulo: ROTULOS[estado] };
  });
  const porInicio = (a: AlertaComEstado, b: AlertaComEstado) => Date.parse(b.inicio) - Date.parse(a.inicio);
  return {
    vigentes: comEstado.filter((a) => a.estado === "vigente").sort(porInicio),
    aindaNaoIniciados: comEstado.filter((a) => a.estado === "ainda_nao_iniciado").sort(porInicio),
    semValidadePublicada: comEstado.filter((a) => a.estado === "sem_validade_publicada").sort(porInicio),
    /** Histórico: só alertas oficiais já expirados, sempre rotulados. */
    historicoExpirados: comEstado.filter((a) => a.estado === "expirado").sort(porInicio),
    aviso:
      "Alertas reproduzidos de avisos oficiais (INMET/Defesa Civil). Em emergência, siga as instruções do órgão oficial e ligue 193 (Bombeiros) ou 199 (Defesa Civil). Este portal não envia alertas por e-mail, SMS ou push.",
    lacuna: comEstado.length
      ? null
      : "Nenhum alerta oficial coletado para esta área nesta base. Ausência aqui não prova que não haja aviso vigente — confira o INMET e a Defesa Civil.",
  };
}

/** Loader com fetch/URL injetados; inválidos são contados e descartados. */
export async function carregarAlertasClima(deps: {
  fetchJson: (url: string) => Promise<unknown>;
  url: string;
}): Promise<{ alertas: AlertaClima[]; descartados: number }> {
  const bruto = await deps.fetchJson(deps.url);
  const itens = Array.isArray(bruto) ? bruto : ((bruto as { alertas?: unknown[] })?.alertas ?? []);
  const alertas: AlertaClima[] = [];
  let descartados = 0;
  for (const item of itens) {
    try {
      alertas.push(parseAlertaClima(item));
    } catch {
      descartados += 1;
    }
  }
  return { alertas, descartados };
}
