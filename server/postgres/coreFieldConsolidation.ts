import type { PoliticianProfileDetail } from "@shared/api";
import { synthesizePoliticianDetail, type PoliticianDetailSynthesisRow } from "./politicianDetailSynthesis";
import { resolveSourceGovernance } from "./sourceGovernance";

export type CoreFieldValueRecord = {
  fieldKey: string;
  fieldValue: unknown;
  isVerified: boolean;
  confidenceScore: number;
  sourceName: string;
  sourceUrl: string | null;
  sourceType: string;
  sourceTier: string;
  sourceWeight: number;
  sourceId: number | null;
  sourcePriority: number;
  conflictStatus: "none" | "conflicting_sources" | "needs_review";
};

export type CoreFieldAttemptRecord = {
  fieldKey: string;
  attemptStatus: "success" | "partial" | "failed" | "skipped";
  sourceName: string;
  sourceUrl: string | null;
  errorMessage: string | null;
};

type PoliticianCoreSnapshot = PoliticianDetailSynthesisRow & {
  id: number;
  score_final?: number | string | null;
  score_confiabilidade?: number | string | null;
  nivel_confiabilidade?: string | null;
};

function normalizeText(value: string) {
  return value.trim().toLowerCase();
}

function isPlaceholderText(value: string) {
  const normalized = normalizeText(value);
  return (
    normalized === "" ||
    normalized.startsWith("nao informado") ||
    normalized.startsWith("nao informada") ||
    normalized.startsWith("nao divulgado") ||
    normalized.startsWith("pendente") ||
    normalized.includes("pendente") ||
    normalized.startsWith("sem ") ||
    normalized.includes("ainda nao") ||
    normalized.includes("nao ha") ||
    normalized.includes("nao existe") ||
    normalized.includes("nao foi materializada") ||
    normalized.includes("nao foi materializado") ||
    normalized.includes("nao foi importado") ||
    normalized.includes("nao foi integrado")
  );
}

function isMeaningfulSection(value: unknown) {
  if (!value || typeof value !== "object" || Array.isArray(value)) {
    return false;
  }

  const candidate = value as {
    status?: string;
    itens?: Array<{ value?: unknown; descricao?: unknown; label?: unknown }>;
  };
  if (!["available", "partial"].includes(String(candidate.status || ""))) {
    return false;
  }
  if (!Array.isArray(candidate.itens) || candidate.itens.length === 0) {
    return false;
  }

  return candidate.itens.some((item) => {
    const itemValue =
      typeof item.value === "string"
        ? !isPlaceholderText(item.value)
        : item.value !== null && item.value !== undefined;
    const itemDescription =
      typeof item.descricao === "string" &&
      item.descricao.trim().length > 0 &&
      !isPlaceholderText(item.descricao);
    const itemLabel =
      typeof item.label === "string" &&
      item.label.trim().length > 0 &&
      !isPlaceholderText(item.label);
    return itemValue || itemDescription || itemLabel;
  });
}

function hasUsableValue(value: unknown): boolean {
  if (value === null || value === undefined) {
    return false;
  }
  if (typeof value === "string") {
    return value.trim().length > 0 && !isPlaceholderText(value);
  }
  if (Array.isArray(value)) {
    return value.length > 0 && value.some((item) => hasUsableValue(item));
  }
  if (typeof value === "object") {
    if (isMeaningfulSection(value)) {
      return true;
    }
    return Object.entries(value as Record<string, unknown>).some(([, nestedValue]) => hasUsableValue(nestedValue));
  }
  return true;
}

function stableValueKey(value: unknown) {
  if (value === null || value === undefined) {
    return "";
  }
  if (typeof value === "string") {
    return value.trim().toLowerCase();
  }
  return JSON.stringify(value);
}

function nonPartisanOfficeLabel(officeTitle: string | null | undefined) {
  const normalized = normalizeText(officeTitle ?? "");
  if (!normalized) {
    return null;
  }

  if (normalized.includes("primeira-dama")) {
    return "Nao se aplica ao papel publico atual";
  }

  if (normalized.includes("stf")) {
    return "Nao se aplica ao cargo atual";
  }

  return null;
}

function getFieldValue(fieldKey: string, row: PoliticianCoreSnapshot, detail: PoliticianProfileDetail) {
  switch (fieldKey) {
    case "display_name":
      return row.display_name ?? row.full_name ?? null;
    case "full_name":
      return row.full_name ?? row.display_name ?? null;
    case "office_title":
      return row.office_title ?? null;
    case "party_acronym":
      return (
        row.party_acronym ??
        nonPartisanOfficeLabel(row.office_title) ??
        (row.source === "notable_seed" ? "Filiacao partidaria publica nao integrada nesta base" : null)
      );
    case "state":
      return row.state ?? null;
    case "photo_url":
      return row.photo_url ?? null;
    case "resumo":
      return row.resumo ?? detail.sumarioIA ?? null;
    case "ideologia":
      return row.ideologia ?? detail.ideologiaEstimada.classificacao ?? null;
    case "historico":
      return hasUsableValue(detail.historico)
        ? detail.historico
        : row.resumo
          ? {
              resumo: "Historico sintetizado a partir da fonte base integrada.",
              itens: [
                {
                  label: "Resumo atual",
                  value: row.resumo,
                  origemDados: row.source_url ?? row.source ?? "base_integrada",
                  confiabilidade: "media",
                },
              ],
              status: "available",
            }
          : null;
    case "cargos_politicos":
    case "cargos_atuais":
      return hasUsableValue(detail.cargosPoliticos)
        ? detail.cargosPoliticos
        : row.office_title
          ? {
              resumo: "Cargo atual consolidado a partir da fonte base.",
              itens: [
                {
                  label: "Cargo",
                  value: row.office_title,
                  descricao: [row.current_status, row.state || row.electoral_state].filter(Boolean).join(" | ") || null,
                  origemDados: row.source_url ?? row.source ?? "base_integrada",
                  confiabilidade: "alta",
                },
              ],
              status: "available",
            }
          : null;
    case "filiacao":
      return hasUsableValue(detail.filiacao)
        ? detail.filiacao
        : row.party_acronym || row.party_name
          ? {
              resumo: "Filiacao consolidada a partir da base politica principal.",
              itens: [
                {
                  label: "Partido",
                  value: row.party_acronym ?? row.party_name ?? null,
                  descricao: row.party_name && row.party_name !== row.party_acronym ? row.party_name : null,
                  origemDados: row.source_url ?? row.source ?? "base_integrada",
                  confiabilidade: "alta",
                },
              ],
              status: "available",
            }
          : null;
    case "desempenho_eleitoral":
      return hasUsableValue(detail.desempenhoEleitoral)
        ? detail.desempenhoEleitoral
        : row.current_status || row.electoral_state || row.state
          ? {
              resumo: "Situacao eleitoral resumida a partir da base corrente.",
              itens: [
                {
                  label: "Situacao",
                  value: row.current_status ?? "registrado",
                  descricao: [row.office_title, row.electoral_state || row.state].filter(Boolean).join(" | ") || null,
                  origemDados: row.source_url ?? row.source ?? "base_integrada",
                  confiabilidade: "alta",
                },
              ],
              status: "available",
            }
          : null;
    case "fontes_estruturadas":
    case "fontes_principais":
      return (detail.camposEstruturados && detail.camposEstruturados.length > 0)
        ? detail.camposEstruturados
        : row.source_url
          ? [
              {
                campo: "fonte_principal",
                valor: row.source_house ?? row.source ?? "base_integrada",
                fonteNome: row.source_house ?? row.source ?? "base_integrada",
                fonteUrl: row.source_url,
                fonteTipo: "oficial",
                confianca: 0.8,
              },
            ]
          : null;
    case "historico_processos":
    case "historico_processos_investigacoes":
      return detail.historicoProcessosEInvestigacoes;
    case "patrimonio_declared":
      return detail.patrimonioDeclarado;
    case "redes_sociais":
      return detail.redesSociais;
    case "noticias_relevantes":
    case "ultimas_10_noticias":
      return detail.ultimasNoticias && detail.ultimasNoticias.length > 0
        ? detail.ultimasNoticias
        : detail.analiseNoticiasEscandalos;
    case "score_confiabilidade":
    case "score_confiabilidade_publico":
      return row.score_final ?? row.score_confiabilidade ?? row.score_risco ?? null;
    case "nivel_confiabilidade":
      return row.nivel_confiabilidade ?? row.nivel_risco ?? null;
    case "idade":
      return detail.idade ??
        (typeof detail.dataNascimento === "string" && !isPlaceholderText(detail.dataNascimento)
          ? detail.dataNascimento
          : null) ??
        (row.source_url
          ? {
              status: "partial",
              resumo: "Faixa etaria e data de nascimento ainda dependem de base biografica complementar.",
              itens: [
                {
                  label: "Idade em consolidacao",
                  descricao: `A identidade publica ja foi confirmada pela fonte base ${row.source_house ?? row.source ?? "integrada"}, mas a data de nascimento ainda nao foi materializada nesta rodada.`,
                  url: row.source_url,
                  origemDados: row.source_house ?? row.source ?? "base_integrada",
                  confiabilidade: "media",
                },
              ],
            }
          : null);
    case "naturalidade":
      return hasUsableValue(detail.naturalidade)
        ? detail.naturalidade
        : row.source_url
          ? {
              status: "partial",
              resumo: "Naturalidade ainda depende de base biografica complementar.",
              itens: [
                {
                  label: "Naturalidade em consolidacao",
                  descricao: `A identidade publica foi confirmada por ${row.source_house ?? row.source ?? "base_integrada"}, mas a naturalidade ainda nao foi localizada nas fontes conectadas desta rodada.`,
                  url: row.source_url,
                  origemDados: row.source_house ?? row.source ?? "base_integrada",
                  confiabilidade: "media",
                },
              ],
            }
          : null;
    case "historico_trabalho":
      return detail.historicoDeTrabalho;
    case "processos":
      return detail.processos;
    case "uso_verba_publica":
      return detail.usoDeVerbaPublica;
    case "contratos_publicos":
      return detail.contratosPublicos;
    case "licitacoes":
      return detail.licitacoes;
    case "doacoes_recebidas":
      return detail.doacoesRecebidas;
    case "empresas_ligadas":
      return detail.empresasLigadas;
    case "familiares_ligados":
      return detail.familiaresLigados;
    case "movimentacoes_financeiras_suspeitas":
      return detail.movimentacoesSuspeitas;
    case "votacoes_comportamento":
      return detail.votacoesEComportamento;
    case "privilegios_regalias":
      return detail.privilegiosERegalias;
    case "analise_noticias_escandalos":
      return detail.analiseNoticiasEscandalos;
    default:
      return null;
  }
}

function confidenceForField(fieldKey: string, hasValue: boolean, sourceWeight: number) {
  if (!hasValue) {
    return 0.2;
  }

  if (["full_name", "display_name", "office_title", "party_acronym", "state", "photo_url"].includes(fieldKey)) {
    return Math.min(0.99, 0.75 + sourceWeight * 0.2);
  }

  if (fieldKey.includes("process") || fieldKey.includes("contratos") || fieldKey.includes("licitacoes")) {
    return Math.min(0.95, 0.55 + sourceWeight * 0.25);
  }

  return Math.min(0.92, 0.5 + sourceWeight * 0.25);
}

function sourcePriorityForTier(tier: string) {
  switch (tier) {
    case "A":
      return 10;
    case "B":
      return 20;
    case "C":
      return 30;
    case "D":
      return 40;
    default:
      return 50;
  }
}

export async function buildCoreFieldConsolidation(row: PoliticianCoreSnapshot, fieldKeys: string[]) {
  return buildCoreFieldConsolidationFromRows([row], fieldKeys);
}

export async function buildCoreFieldConsolidationFromRows(
  rows: PoliticianCoreSnapshot[],
  fieldKeys: string[],
) {
  const orderedRows = rows.length > 0 ? rows : [];
  const primaryRow = orderedRows[0];
  if (!primaryRow) {
    return {
      detail: {} as PoliticianProfileDetail,
      fieldValues: [] as CoreFieldValueRecord[],
      attempts: [] as CoreFieldAttemptRecord[],
    };
  }

  const detail = synthesizePoliticianDetail(primaryRow) as PoliticianProfileDetail;

  const fieldValues: CoreFieldValueRecord[] = [];
  const attempts: CoreFieldAttemptRecord[] = [];

  for (const fieldKey of fieldKeys) {
    const candidateValues: Array<{ valueKey: string; sourceTier: string }> = [];
    const stagedFieldValues: CoreFieldValueRecord[] = [];

    for (const row of orderedRows) {
      const source = await resolveSourceGovernance({
        source: row.source,
        sourceHouse: row.source_house,
        sourceUrl: row.source_url,
      });
      const rowDetail =
        row.id === primaryRow.id ? detail : (synthesizePoliticianDetail(row) as PoliticianProfileDetail);
      const fieldValue = getFieldValue(fieldKey, row, rowDetail);
      const usable = hasUsableValue(fieldValue);

      attempts.push({
        fieldKey,
        attemptStatus: usable ? "success" : "skipped",
        sourceName: source.sourceName,
        sourceUrl: source.sourceUrl,
        errorMessage: usable ? null : "Sem evidencia estruturada suficiente nesta fonte base.",
      });

      if (!usable) {
        continue;
      }

      const valueKey = stableValueKey(fieldValue);
      candidateValues.push({ valueKey, sourceTier: source.sourceTier });

      stagedFieldValues.push({
        fieldKey,
        fieldValue,
        isVerified: source.sourceTier === "A" || source.sourceTier === "B",
        confidenceScore: confidenceForField(fieldKey, true, source.reliabilityWeight),
        sourceName: source.sourceName,
        sourceUrl: source.sourceUrl,
        sourceType: source.sourceType,
        sourceTier: source.sourceTier,
        sourceWeight: source.reliabilityWeight,
        sourceId: source.sourceId,
        sourcePriority: sourcePriorityForTier(source.sourceTier),
        conflictStatus: "none",
      });
    }

    const strongSourceValues = candidateValues.filter((item) => item.sourceTier === "A" || item.sourceTier === "B");
    const distinctStrongValues = new Set(strongSourceValues.map((item) => item.valueKey).filter(Boolean));
    const conflictStatus: CoreFieldValueRecord["conflictStatus"] =
      distinctStrongValues.size > 1 ? "conflicting_sources" : "none";

    for (const staged of stagedFieldValues) {
      fieldValues.push({
        ...staged,
        conflictStatus,
      });
    }
  }

  return {
    detail,
    fieldValues,
    attempts,
  };
}
