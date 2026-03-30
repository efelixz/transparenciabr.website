import type { PoliticianListItem } from "@shared/api";

export interface PartySearchRecord {
  id: string;
  sigla: string;
  nome: string | null;
  representatives: number;
  estados: string[];
}

function normalizeText(value: string) {
  return value
    .normalize("NFD")
    .replace(/[\u0300-\u036f]/g, "")
    .toLowerCase()
    .trim();
}

export const partySearchClient = {
  searchFromPoliticians(items: PoliticianListItem[], query: string, limit = 10) {
    const queryText = normalizeText(query);
    const grouped = new Map<string, PartySearchRecord>();

    for (const item of items) {
      if (!item.partido) continue;
      const key = item.partido;
      const existing = grouped.get(key) ?? {
        id: `party-${key.toLowerCase()}`,
        sigla: key,
        nome: item.partidoNome,
        representatives: 0,
        estados: [],
      };
      existing.representatives += 1;
      if (item.estado && !existing.estados.includes(item.estado)) {
        existing.estados.push(item.estado);
      }
      grouped.set(key, existing);
    }

    return [...grouped.values()]
      .filter((party) => {
        if (!queryText) return true;
        const haystack = normalizeText(`${party.sigla} ${party.nome ?? ""}`);
        return haystack.includes(queryText);
      })
      .sort((left, right) => right.representatives - left.representatives)
      .slice(0, limit);
  },
};
