/**
 * Campos biográficos/eleitorais do consulta_cand do TSE que a ficha pode mostrar.
 *
 * Antes: o importador de eleitos descartava tudo além de nome/cargo/partido/UF,
 * e o backfill de 2024 gravava só a UF de nascimento chamando de
 * "naturalidade" (naturalidade é município + UF). Aqui mapeamos o que a fonte
 * traz, sem CPF/título de eleitor (identificadores sensíveis não vão para a
 * ficha) e sem transformar ausência em valor: campo ausente vira null e não
 * entra no detail_json.
 */
export function normalizeTseNullable(value: string | undefined | null): string | null {
  const normalized = (value || "").trim();
  if (!normalized || ["#NULO", "#NULO#", "#NE", "#NE#", "-1", "-3", "-4"].includes(normalized)) return null;
  const plain = normalized
    .normalize("NFD")
    .replace(/[\u0300-\u036f]/g, "")
    .toUpperCase();
  if (plain.includes("NAO DIVULG")) return null;
  return normalized;
}

export function normalizeTseEmail(value: string | undefined | null): string | null {
  const normalized = normalizeTseNullable(value);
  if (!normalized || !normalized.includes("@")) return null;
  return normalized.toLowerCase();
}

/** DT_NASCIMENTO do TSE vem dd/mm/aaaa; devolve ISO ou null se inválida. */
export function parseTseBirthDate(value: string | undefined | null): string | null {
  const raw = normalizeTseNullable(value);
  if (!raw) return null;
  const br = raw.match(/^(\d{2})\/(\d{2})\/(\d{4})$/);
  const iso = br ? `${br[3]}-${br[2]}-${br[1]}` : /^\d{4}-\d{2}-\d{2}$/.test(raw) ? raw : null;
  if (!iso) return null;
  const date = new Date(`${iso}T12:00:00Z`);
  if (Number.isNaN(date.getTime()) || date.toISOString().slice(0, 10) !== iso) return null;
  const year = Number(iso.slice(0, 4));
  return year >= 1900 && year <= new Date().getFullYear() ? iso : null;
}

export type TseBioFields = {
  email: string | null;
  birthDate: string | null;
  birthState: string | null;
  birthCity: string | null;
  naturalidade: string | null;
  occupation: string | null;
  education: string | null;
  maritalStatus: string | null;
  gender: string | null;
  /** Município/UF da unidade eleitoral da candidatura (NM_UE), não residência. */
  electoralUnit: string | null;
  electoralUnitCode: string | null;
  candidateNumber: string | null;
  /** DS_SIT_TOT_TURNO exato (ex.: "ELEITO POR QP"), não só "eleito". */
  resultStatus: string | null;
  reelection: boolean | null;
  coalition: string | null;
};

export function mapTseBioRow(
  columns: string[],
  index: Record<string, number>,
): TseBioFields {
  const get = (name: string) =>
    Number.isInteger(index[name]) ? normalizeTseNullable(columns[index[name]]) : null;
  const birthCity = get("NM_MUNICIPIO_NASCIMENTO");
  const birthState = get("SG_UF_NASCIMENTO");
  const reelectionRaw = get("ST_REELEICAO")?.toUpperCase();
  return {
    email: normalizeTseEmail(get("DS_EMAIL") ?? get("NM_EMAIL")),
    birthDate: parseTseBirthDate(Number.isInteger(index.DT_NASCIMENTO) ? columns[index.DT_NASCIMENTO] : null),
    birthState,
    birthCity,
    naturalidade: birthCity ? (birthState ? `${birthCity} - ${birthState}` : birthCity) : null,
    occupation: get("DS_OCUPACAO"),
    education: get("DS_GRAU_INSTRUCAO"),
    maritalStatus: get("DS_ESTADO_CIVIL"),
    gender: get("DS_GENERO"),
    electoralUnit: get("NM_UE"),
    electoralUnitCode: get("SG_UE"),
    candidateNumber: get("NR_CANDIDATO"),
    resultStatus: get("DS_SIT_TOT_TURNO"),
    reelection: reelectionRaw === "S" ? true : reelectionRaw === "N" ? false : null,
    coalition: get("NM_COLIGACAO") ?? get("DS_COMPOSICAO_COLIGACAO"),
  };
}

/**
 * Fragmento de detail_json com proveniência TSE. Só inclui o que existe;
 * ocupação vira seção historicoDeTrabalho rotulada como declarada, sem
 * apagar seção mais rica já existente (quem grava decide o merge).
 */
export function tseBioDetailFragment(
  bio: TseBioFields,
  electionYear: number,
  sourceUrl: string | null,
): Record<string, unknown> {
  const fragment: Record<string, unknown> = {};
  if (bio.birthDate) fragment.dataNascimento = bio.birthDate;
  if (bio.birthState) fragment.estadoNascimento = bio.birthState;
  if (bio.naturalidade) fragment.naturalidade = bio.naturalidade;
  if (bio.education) fragment.grauInstrucao = bio.education;
  if (bio.maritalStatus) fragment.estadoCivil = bio.maritalStatus;
  if (bio.gender) fragment.genero = bio.gender;
  if (bio.electoralUnit) fragment.unidadeEleitoral = bio.electoralUnit;
  if (bio.resultStatus || bio.candidateNumber) {
    fragment.identificadoresPublicos = {
      numeroCandidatura: bio.candidateNumber,
      situacaoEleitoral: bio.resultStatus,
      referenciasSituacao: sourceUrl ? [sourceUrl] : [],
    };
  }
  if (bio.occupation) {
    fragment.historicoDeTrabalho = {
      status: "available",
      resumo: `Ocupação declarada na candidatura ao TSE em ${electionYear}. Não é histórico completo de trabalho.`,
      itens: [
        {
          label: "Ocupação declarada ao TSE",
          value: bio.occupation,
          descricao: `Informação biográfica declarada no registro eleitoral de ${electionYear}.`,
          url: sourceUrl,
          origemDados: `TSE ${electionYear}`,
          confiabilidade: "alta",
        },
      ],
    };
  }
  const electionItems = [
    bio.resultStatus
      ? {
          label: `Resultado em ${electionYear}`,
          value: bio.resultStatus,
          descricao: bio.electoralUnit
            ? `Unidade eleitoral: ${bio.electoralUnit}. Situação final registrada pelo TSE; eleito não significa necessariamente em exercício hoje.`
            : "Situação final registrada pelo TSE; eleito não significa necessariamente em exercício hoje.",
          url: sourceUrl,
          origemDados: `TSE ${electionYear}`,
          confiabilidade: "alta",
        }
      : null,
    bio.reelection !== null
      ? {
          label: `Candidatura à reeleição em ${electionYear}`,
          value: bio.reelection ? "Sim, segundo o TSE" : "Não, segundo o TSE",
          url: sourceUrl,
          origemDados: `TSE ${electionYear}`,
          confiabilidade: "alta",
        }
      : null,
    bio.coalition
      ? {
          label: `Coligação/federação em ${electionYear}`,
          value: bio.coalition,
          url: sourceUrl,
          origemDados: `TSE ${electionYear}`,
          confiabilidade: "alta",
        }
      : null,
  ].filter(Boolean);
  if (electionItems.length) {
    fragment.desempenhoEleitoral = {
      status: "partial",
      resumo:
        `Registro da candidatura de ${electionYear} no TSE. Votos recebidos e candidaturas de outros anos ` +
        "só aparecem quando importados; ausência aqui não significa que não existiram.",
      itens: electionItems,
    };
  }
  return fragment;
}
