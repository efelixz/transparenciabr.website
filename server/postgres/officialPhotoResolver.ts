import axios from "axios";
import { cappedAxiosConfig } from "../security/safeUrl";
import { fetchPhotoUrlByCandidateId } from "./tseCandidatePhotos";

type PoliticianPhotoSourceContext = {
  sourceHouse: string | null;
  source: string | null;
  sourceUrl: string | null;
  externalId: string | null;
  officeTitle: string | null;
  displayName: string | null;
  fullName: string | null;
  sourceIdentifiers?: {
    idNoTse: string | null;
    numeroCandidatura: string | null;
    idPublico: string | null;
    situacaoEleitoral: string | null;
    referenciasSituacao: string[];
    baseEleitoral: string | null;
  } | null;
};

const TSE_CARGO_CODE_BY_OFFICE_TITLE: Record<string, string> = {
  PRESIDENTE: "1",
  "VICE-PRESIDENTE": "2",
  GOVERNADOR: "3",
  "VICE-GOVERNADOR": "4",
  SENADOR: "5",
  "DEPUTADO FEDERAL": "6",
  "DEPUTADO ESTADUAL": "7",
  "DEPUTADO DISTRITAL": "8",
  "1O SUPLENTE": "9",
  "2O SUPLENTE": "10",
  PREFEITO: "11",
  "VICE-PREFEITO": "12",
  VEREADOR: "13",
};

const officialHttp = axios.create({
  timeout: 20000,
  ...cappedAxiosConfig(10 * 1024 * 1024),
  headers: {
    "User-Agent": "TransBrasil/1.0 (photo-resolver; contato: dados-publicos)",
    Accept: "application/json",
  },
});

let senateListPromise: Promise<SenadoPhotoRecord[]> | null = null;

type SenadoPhotoRecord = {
  IdentificacaoParlamentar?: {
    CodigoParlamentar?: string | number;
    UrlFotoParlamentar?: string | null;
  };
  CodigoParlamentar?: string | number;
  UrlFotoParlamentar?: string | null;
};

function isNonEmptyString(value: unknown): value is string {
  return typeof value === "string" && value.trim().length > 0;
}

function isNumericId(value: string | null | undefined) {
  return Boolean(value && /^\d+$/.test(value.trim()));
}

function normalizeOfficeTitle(value: string | null | undefined) {
  return String(value || "")
    .normalize("NFD")
    .replace(/[\u0300-\u036f]/g, "")
    .replace(/\s+/g, " ")
    .trim()
    .toUpperCase();
}

export function inferTseCargoCode(officeTitle: string | null | undefined) {
  const normalized = normalizeOfficeTitle(officeTitle);
  return TSE_CARGO_CODE_BY_OFFICE_TITLE[normalized] || null;
}

function normalizePhotoUrl(url: string) {
  const value = url.trim();
  if (value.startsWith("http://") || value.startsWith("https://")) {
    return value;
  }

  return `https://${value.replace(/^\/+/, "")}`;
}

async function fetchCamaraPhotoByDeputyId(deputyId: string) {
  if (!isNumericId(deputyId)) {
    return null;
  }

  try {
    const response = await officialHttp.get(`https://dadosabertos.camara.leg.br/api/v2/deputados/${deputyId}`);
    const photoUrl = response.data?.dados?.ultimoStatus?.urlFoto;
    if (!isNonEmptyString(photoUrl)) {
      return null;
    }

    return photoUrl;
  } catch {
    return null;
  }
}

async function fetchSenadoPhotos() {
  if (!senateListPromise) {
    senateListPromise = officialHttp
      .get("https://legis.senado.leg.br/dadosabertos/senador/lista/atual", {
        headers: {
          "User-Agent": "TransBrasil/1.0 (photo-resolver; contato: dados-publicos)",
          Accept: "application/json",
        },
      })
      .then((response) => {
        const fromTree = response.data?.ListaParlamentarEmExercicio?.Parlamentares;
        const possibleList = fromTree?.Parlamentar ?? fromTree;
        if (Array.isArray(possibleList)) {
          return possibleList as SenadoPhotoRecord[];
        }
        if (possibleList && typeof possibleList === "object") {
          return [possibleList as SenadoPhotoRecord];
        }
        return [];
      })
      .catch(() => []);
  }

  return senateListPromise as Promise<SenadoPhotoRecord[]>;
}

async function fetchSenadoPhotoByCode(code: string) {
  if (!isNumericId(code)) {
    return null;
  }

  try {
    const senators = await fetchSenadoPhotos();
    const match = senators.find((senator) => {
      const info = senator.IdentificacaoParlamentar ?? senator;
      return String(info?.CodigoParlamentar || "") === code.trim();
    });
    const info = match?.IdentificacaoParlamentar ?? match;
    const photoUrl = info?.UrlFotoParlamentar;
    if (!isNonEmptyString(photoUrl)) {
      return null;
    }

    return photoUrl;
  } catch {
    return null;
  }
}

function parseTseContext(
  source: string | null,
  sourceUrl: string | null,
  externalId: string | null,
  officeTitle: string | null,
) {
  if (!source || !source.startsWith("tse_consulta_cand_")) {
    return null;
  }

  const yearMatch = source.match(/tse_consulta_cand_(\d{4})$/);
  if (!yearMatch || !externalId) {
    return null;
  }

  const fragment = (sourceUrl || "").split("#")[1] || "";
  const [electionCode, sgUe, thirdPart] = fragment.split("-");
  if (!electionCode || !sgUe) {
    return null;
  }

  const inferredCargoCode =
    thirdPart && thirdPart !== externalId && /^\d{1,3}$/.test(thirdPart)
      ? thirdPart
      : inferTseCargoCode(officeTitle) || undefined;

  return {
    year: Number(yearMatch[1]),
    electionCode,
    sgUe,
    cargoCode: inferredCargoCode,
    candidateId: externalId,
  };
}

export async function resolveOfficialPoliticianPhoto(context: PoliticianPhotoSourceContext) {
  const sourceValue = (context.source || "").toLowerCase();
  const sourceHouse =
    (context.sourceHouse || "").toLowerCase().trim() ||
    (sourceValue.includes("camara")
      ? "camara"
      : sourceValue.includes("senado")
        ? "senado"
        : sourceValue.startsWith("tse_consulta_cand_")
          ? "tse"
          : "");

  if (sourceHouse === "camara") {
    const camaraPhoto = await fetchCamaraPhotoByDeputyId(context.externalId || "");
    if (camaraPhoto) return camaraPhoto;
  }

  if (sourceHouse === "senado") {
    const senateCode = context.externalId || context.sourceIdentifiers?.idPublico || null;
    const senatePhoto = senateCode ? await fetchSenadoPhotoByCode(senateCode) : null;
    if (senatePhoto) return senatePhoto;
  }

  const tseContext = parseTseContext(
    context.source,
    context.sourceUrl,
    context.externalId,
    context.officeTitle,
  );
  if (tseContext) {
    const tsePhoto = await fetchPhotoUrlByCandidateId(tseContext);
    if (tsePhoto) return tsePhoto;
  }

  return null;
}

export function normalizeOfficialPhotoUrl(url: string | null) {
  if (!url) return null;
  return normalizePhotoUrl(url);
}
