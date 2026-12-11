/**
 * Regra conservadora para ligar um sócio de empresa (base da Receita Federal) a um
 * candidato (base do TSE). A Receita mostra só os seis dígitos centrais do CPF do
 * sócio pessoa física. Por isso, o vínculo só é sugerido quando:
 *   1. o nome normalizado é igual; e
 *   2. os seis dígitos centrais batem; e
 *   3. existe exatamente um candidato com essas duas coincidências.
 * Qualquer caso ambíguo fica sem vínculo. O resultado é uma correspondência a verificar,
 * não uma prova de vínculo.
 */

export interface PartnerRecord {
  name: string;
  maskedCpf: string;
}

export interface CandidateRecord {
  id: string;
  name: string;
  cpfDigits: string;
}

export type MatchOutcome =
  | { status: "vinculo_provavel"; candidateId: string; rule: string }
  | { status: "ambiguo"; candidateIds: string[]; rule: string }
  | { status: "sem_correspondencia"; rule: string };

export const MATCH_RULE = "nome normalizado igual e seis dígitos centrais do CPF iguais, com um único candidato";

export function normalizeName(value: string): string {
  return value
    .normalize("NFD")
    .replace(/[̀-ͯ]/g, "")
    .replace(/[^A-Za-z0-9 ]/g, " ")
    .replace(/\s+/g, " ")
    .trim()
    .toUpperCase();
}

/** Extrai os seis dígitos centrais de um CPF mascarado (ex.: "***.123.456-**"). Retorna null se o formato não for esse. */
export function centralCpfDigits(maskedCpf: string): string | null {
  const digits = maskedCpf.replace(/\D/g, "");
  return digits.length === 6 ? digits : null;
}

/** Dígitos centrais (posições 4 a 9) de um CPF completo com 11 dígitos. */
export function cpfCentralDigits(cpf: string): string | null {
  const digits = cpf.replace(/\D/g, "");
  return digits.length === 11 ? digits.slice(3, 9) : null;
}

export function matchPartner(partner: PartnerRecord, candidates: CandidateRecord[]): MatchOutcome {
  const central = centralCpfDigits(partner.maskedCpf);
  const name = normalizeName(partner.name);
  if (!central || !name) return { status: "sem_correspondencia", rule: "CPF mascarado sem seis dígitos centrais ou nome vazio" };

  const hits = candidates.filter((candidate) => normalizeName(candidate.name) === name && cpfCentralDigits(candidate.cpfDigits) === central);
  if (hits.length === 1) return { status: "vinculo_provavel", candidateId: hits[0].id, rule: MATCH_RULE };
  if (hits.length > 1) return { status: "ambiguo", candidateIds: hits.map((hit) => hit.id), rule: MATCH_RULE };
  return { status: "sem_correspondencia", rule: MATCH_RULE };
}
