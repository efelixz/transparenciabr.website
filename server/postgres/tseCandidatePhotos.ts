import axios from "axios";
import { cappedAxiosConfig } from "../security/safeUrl";

type CandidateApiRecord = {
  id?: number | string | null;
  fotoUrl?: string | null;
  fotoUrlPublicavel?: boolean | null;
  eleicao?: {
    id?: number | string | null;
  } | null;
};

const TSE_CANDIDATURA_API_BASE =
  "https://divulgacandcontas.tse.jus.br/divulga/rest/v1/candidatura";

const tseHttp = axios.create({
  timeout: 30000,
  ...cappedAxiosConfig(10 * 1024 * 1024),
  headers: {
    "User-Agent": "TransBrasil/1.0",
    Accept: "application/json",
  },
});

function isNonEmptyString(value: unknown): value is string {
  return typeof value === "string" && value.trim().length > 0;
}

function normalizePhotoUrl(url: string): string {
  const value = url.trim();
  if (value.startsWith("http://") || value.startsWith("https://")) {
    return value;
  }

  return `https://divulgacandcontas.tse.jus.br${value.startsWith("/") ? "" : "/"}${value}`;
}

function extractOfficialPhotoUrl(candidate: CandidateApiRecord | null | undefined) {
  if (!candidate) return null;
  if (candidate.fotoUrlPublicavel !== true) return null;
  if (!isNonEmptyString(candidate.fotoUrl)) return null;
  return normalizePhotoUrl(candidate.fotoUrl);
}

export async function fetchPhotoMapByCandidateList(params: {
  year: number;
  sgUe: string;
  electionCode: string;
  cargoCode: string;
}) {
  const { year, sgUe, electionCode, cargoCode } = params;

  const url = `${TSE_CANDIDATURA_API_BASE}/listar/${year}/${sgUe}/${electionCode}/${cargoCode}/candidatos`;
  const response = await tseHttp.get(url);

  const list = Array.isArray(response.data?.candidatos) ? response.data.candidatos : [];
  const map = new Map<string, string>();

  for (const candidate of list as CandidateApiRecord[]) {
    const id = candidate?.id;
    if (id == null) continue;

    const directPhoto = extractOfficialPhotoUrl(candidate);
    if (directPhoto) {
      map.set(String(id), directPhoto);
      continue;
    }

    const resolvedPhoto = await fetchPhotoUrlByCandidateId({
      year,
      sgUe,
      electionCode,
      cargoCode,
      candidateId: String(id),
    });

    if (resolvedPhoto) {
      map.set(String(id), resolvedPhoto);
    }
  }

  return map;
}

export async function fetchPhotoUrlByCandidateId(params: {
  year: number;
  sgUe: string;
  electionCode: string;
  cargoCode?: string;
  candidateId: string;
}) {
  const { year, sgUe, electionCode, cargoCode, candidateId } = params;

  const fetchCandidateByElection = async (election: string) => {
    const url = `${TSE_CANDIDATURA_API_BASE}/buscar/${year}/${sgUe}/${election}/candidato/${candidateId}`;
    const response = await tseHttp.get(url, {
      validateStatus: (status) => status >= 200 && status < 500,
    });

    if (response.status !== 200) {
      return null;
    }

    return response.data as CandidateApiRecord;
  };

  const fetchCandidateFromList = async (election: string) => {
    if (!cargoCode) {
      return null;
    }

    const url = `${TSE_CANDIDATURA_API_BASE}/listar/${year}/${sgUe}/${election}/${cargoCode}/candidatos`;
    const response = await tseHttp.get(url, {
      validateStatus: (status) => status >= 200 && status < 500,
    });

    if (response.status !== 200) {
      return null;
    }

    const candidatos = Array.isArray(response.data?.candidatos) ? response.data.candidatos : [];
    return (
      (candidatos as CandidateApiRecord[]).find((candidate) => {
        if (candidate?.id == null) return false;
        return String(candidate.id) === String(candidateId);
      }) || null
    );
  };

  try {
    const candidate = await fetchCandidateByElection(electionCode);
    const listCandidate = await fetchCandidateFromList(electionCode);
    const resolvedCandidate = listCandidate || candidate;

    const directPhoto = extractOfficialPhotoUrl(resolvedCandidate);
    if (directPhoto) {
      return directPhoto;
    }

    const resolvedElectionId = resolvedCandidate?.eleicao?.id;
    if (resolvedElectionId == null) {
      return null;
    }

    const candidateWithElectionId = await fetchCandidateByElection(String(resolvedElectionId));
    if (!candidateWithElectionId) {
      return null;
    }

    return extractOfficialPhotoUrl(candidateWithElectionId);
  } catch {
    return null;
  }
}
