import {
  BCB_PRESIDENTES_URL,
  CAMARA_API_BASE,
  MPF_PGR_URL,
  SENADO_API_BASE,
  STF_COMPOSICAO_URL,
  type ExecutiveOfficeRecord,
} from "../../postgres/executiveOffices";
import type { CargoAvaliado, Lacuna } from "./contratos";

/**
 * Itens 3, 4 e 5 — exercício confirmado ou lacuna rotulada.
 *
 * Avalia os registros do importador existente
 * (server/postgres/importExecutiveOffices.ts) sem reescrevê-lo:
 * - Governadores (3): o TSE comprova eleição, não exercício. Só
 *   `status=em_exercicio` de fonte oficial atual confirma; `eleito`
 *   vira "eleito, exercício não confirmado" por UF (27 UFs sempre
 *   presentes na avaliação, mesmo sem registro).
 * - Presidências Câmara/Senado (4): exatamente 1 titular atual por
 *   casa, da API oficial da casa; 0 = lacuna, >1 = ambíguo (não
 *   escolhemos um).
 * - STF/PGR/Banco Central (5): 1 titular atual da fonte oficial de
 *   cada órgão; ausência vira lacuna nomeada com a fonte esperada
 *   (403/JS já observados neste ambiente — docs/CARGOS_EXECUTIVO.md).
 */

export const UFS = [
  "AC", "AL", "AP", "AM", "BA", "CE", "DF", "ES", "GO", "MA", "MT", "MS",
  "MG", "PA", "PB", "PR", "PE", "PI", "RJ", "RN", "RS", "RO", "RR", "SC",
  "SP", "SE", "TO",
] as const;

function lacunaGovernador(uf: string, eleito: boolean): Lacuna {
  return {
    codigo: eleito
      ? "governador_exercicio_nao_confirmado"
      : "governador_sem_registro_oficial",
    descricao: eleito
      ? `Eleição comprovada pelo TSE, mas o exercício atual em ${uf} não foi confirmado por fonte oficial estadual nesta coleta. Renúncia, afastamento ou posse de sucessor não aparecem no registro eleitoral.`
      : `Nenhum registro oficial de governador de ${uf} na última coleta; não exibimos nome sem fonte.`,
    fonteEsperada: `Governo do estado (${uf}) · portal oficial / TSE consulta_cand (eleição)`,
    fonteUrl: null,
  };
}

export function avaliarGovernadores(
  registros: readonly ExecutiveOfficeRecord[],
): CargoAvaliado[] {
  return UFS.map((uf) => {
    const daUf = registros.filter(
      (r) => r.officeCode === "governador" && r.jurisdictionCode === uf,
    );
    const emExercicio = daUf.filter((r) => r.status === "em_exercicio" && r.isCurrent);
    if (emExercicio.length === 1) {
      const r = emExercicio[0];
      return {
        officeCode: "governador",
        rotulo: `Governador(a) de ${uf}`,
        jurisdicao: uf,
        estado: "confirmado" as const,
        pessoa: r.person.fullName,
        fonteNome: r.sourceName,
        fonteUrl: r.sourceUrl,
        fonteAtualizadaEm: r.sourceUpdatedAt,
        lacuna: null,
      };
    }
    if (emExercicio.length > 1) {
      return {
        officeCode: "governador",
        rotulo: `Governador(a) de ${uf}`,
        jurisdicao: uf,
        estado: "ambiguo" as const,
        pessoa: null,
        fonteNome: null,
        fonteUrl: null,
        fonteAtualizadaEm: null,
        lacuna: {
          codigo: "governador_ambiguo",
          descricao: `Mais de um registro de exercício para ${uf} na fonte coletada; não escolhemos um titular sem revisão.`,
          fonteEsperada: `Governo do estado (${uf}) · portal oficial`,
          fonteUrl: null,
        },
      };
    }
    const eleito = daUf.find((r) => r.status === "eleito");
    return {
      officeCode: "governador",
      rotulo: `Governador(a) de ${uf}`,
      jurisdicao: uf,
      estado: eleito
        ? ("eleito_sem_confirmacao_exercicio" as const)
        : ("lacuna_fonte" as const),
      // Nome do eleito é fato do TSE e pode ser exibido COM o rótulo;
      // o que não afirmamos é o exercício atual.
      pessoa: eleito?.person.fullName ?? null,
      fonteNome: eleito?.sourceName ?? null,
      fonteUrl: eleito?.sourceUrl ?? null,
      fonteAtualizadaEm: eleito?.sourceUpdatedAt ?? null,
      lacuna: lacunaGovernador(uf, Boolean(eleito)),
    };
  });
}

interface CargoUnicoSpec {
  officeCode: string;
  rotulo: string;
  fonteEsperada: string;
  fonteUrl: string;
  codigoLacuna: string;
  descricaoLacuna: string;
}

function avaliarCargoUnico(
  registros: readonly ExecutiveOfficeRecord[],
  spec: CargoUnicoSpec,
): CargoAvaliado {
  const atuais = registros.filter(
    (r) => r.officeCode === spec.officeCode && r.isCurrent && r.status !== "eleito",
  );
  if (atuais.length === 1) {
    const r = atuais[0];
    return {
      officeCode: spec.officeCode,
      rotulo: spec.rotulo,
      jurisdicao: "BR",
      estado: "confirmado",
      pessoa: r.person.fullName,
      fonteNome: r.sourceName,
      fonteUrl: r.sourceUrl,
      fonteAtualizadaEm: r.sourceUpdatedAt,
      lacuna: null,
    };
  }
  if (atuais.length > 1) {
    return {
      officeCode: spec.officeCode,
      rotulo: spec.rotulo,
      jurisdicao: "BR",
      estado: "ambiguo",
      pessoa: null,
      fonteNome: null,
      fonteUrl: null,
      fonteAtualizadaEm: null,
      lacuna: {
        codigo: `${spec.codigoLacuna}_ambiguo`,
        descricao: `A fonte oficial coletada trouxe ${atuais.length} titulares atuais para ${spec.rotulo}; não escolhemos um sem revisão.`,
        fonteEsperada: spec.fonteEsperada,
        fonteUrl: spec.fonteUrl,
      },
    };
  }
  return {
    officeCode: spec.officeCode,
    rotulo: spec.rotulo,
    jurisdicao: "BR",
    estado: "lacuna_fonte",
    pessoa: null,
    fonteNome: null,
    fonteUrl: null,
    fonteAtualizadaEm: null,
    lacuna: {
      codigo: spec.codigoLacuna,
      descricao: spec.descricaoLacuna,
      fonteEsperada: spec.fonteEsperada,
      fonteUrl: spec.fonteUrl,
    },
  };
}

/** Item 4 — presidências das casas, fonte oficial de cada casa. */
export function avaliarPresidenciasCasas(
  registros: readonly ExecutiveOfficeRecord[],
): CargoAvaliado[] {
  return [
    avaliarCargoUnico(registros, {
      officeCode: "presidente-camara",
      rotulo: "Presidente da Câmara dos Deputados",
      fonteEsperada: "Câmara dos Deputados · Dados Abertos (mesa da legislatura)",
      fonteUrl: `${CAMARA_API_BASE}/legislaturas`,
      codigoLacuna: "presidencia_camara_sem_confirmacao",
      descricaoLacuna:
        "A presidência da Câmara não foi confirmada na API oficial da casa nesta coleta; não exibimos titular sem essa fonte.",
    }),
    avaliarCargoUnico(registros, {
      officeCode: "presidente-senado",
      rotulo: "Presidente do Senado Federal",
      fonteEsperada: "Senado Federal · Dados Abertos (cargos dos senadores)",
      fonteUrl: `${SENADO_API_BASE}/senador/lista/atual.json`,
      codigoLacuna: "presidencia_senado_sem_confirmacao",
      descricaoLacuna:
        "A presidência do Senado não foi confirmada nos Dados Abertos do Senado nesta coleta; não exibimos titular sem essa fonte.",
    }),
  ];
}

/** Item 5 — STF, PGR e Banco Central, fonte oficial de cada órgão. */
export function avaliarAutoridadesTopo(
  registros: readonly ExecutiveOfficeRecord[],
): CargoAvaliado[] {
  return [
    avaliarCargoUnico(registros, {
      officeCode: "presidente-stf",
      rotulo: "Presidente do Supremo Tribunal Federal",
      fonteEsperada: "STF · Composição Atual",
      fonteUrl: STF_COMPOSICAO_URL,
      codigoLacuna: "presidencia_stf_sem_confirmacao",
      descricaoLacuna:
        "A presidência do STF não foi confirmada na página oficial de composição nesta coleta (o portal já respondeu HTTP 403 ao coletor); lacuna mantida, titular não inventado.",
    }),
    avaliarCargoUnico(registros, {
      officeCode: "procurador-geral-republica",
      rotulo: "Procurador-Geral da República",
      fonteEsperada: "MPF · página da Procuradoria-Geral da República",
      fonteUrl: MPF_PGR_URL,
      codigoLacuna: "pgr_sem_confirmacao",
      descricaoLacuna:
        "O titular da PGR não foi identificado na página oficial do MPF nesta coleta; lacuna mantida, titular não inventado.",
    }),
    avaliarCargoUnico(registros, {
      officeCode: "presidente-banco-central",
      rotulo: "Presidente do Banco Central do Brasil",
      fonteEsperada: "Banco Central · Presidentes",
      fonteUrl: BCB_PRESIDENTES_URL,
      codigoLacuna: "presidencia_bcb_sem_confirmacao",
      descricaoLacuna:
        "A presidência do Banco Central não foi confirmada na página oficial nesta coleta (a página depende de JavaScript e já não entregou o titular ao coletor); lacuna mantida, titular não inventado.",
    }),
  ];
}

export interface CoberturaCargos {
  governadores: CargoAvaliado[];
  presidenciasCasas: CargoAvaliado[];
  autoridadesTopo: CargoAvaliado[];
  resumo: {
    governadoresConfirmados: number;
    governadoresEleitosSemConfirmacao: number;
    governadoresLacuna: number;
    totalUfs: number;
  };
}

export function avaliarCoberturaCargos(
  registros: readonly ExecutiveOfficeRecord[],
): CoberturaCargos {
  const governadores = avaliarGovernadores(registros);
  return {
    governadores,
    presidenciasCasas: avaliarPresidenciasCasas(registros),
    autoridadesTopo: avaliarAutoridadesTopo(registros),
    resumo: {
      governadoresConfirmados: governadores.filter((g) => g.estado === "confirmado").length,
      governadoresEleitosSemConfirmacao: governadores.filter(
        (g) => g.estado === "eleito_sem_confirmacao_exercicio",
      ).length,
      governadoresLacuna: governadores.filter(
        (g) => g.estado === "lacuna_fonte" || g.estado === "ambiguo",
      ).length,
      totalUfs: UFS.length,
    },
  };
}
