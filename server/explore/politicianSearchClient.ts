import type { PoliticianListItem } from "@shared/api";
import { getPoliticianFacets, listPoliticians } from "../postgres/politiciansReadAdapter";

export interface PoliticianSearchParams {
  query?: string;
  party?: string;
  state?: string;
  house?: string;
  pageSize?: number;
}

export interface PoliticianSearchPayload {
  items: PoliticianListItem[];
  total: number;
  facets: Awaited<ReturnType<typeof getPoliticianFacets>>;
  collectedAt: string;
}

export const politicianSearchClient = {
  async search(params: PoliticianSearchParams): Promise<PoliticianSearchPayload> {
    const [listing, facets] = await Promise.all([
      listPoliticians({
        search: params.query,
        party: params.party,
        state: params.state,
        house: params.house,
        page: 1,
        pageSize: params.pageSize ?? 18,
      }),
      getPoliticianFacets(),
    ]);

    return {
      items: listing.items,
      total: listing.meta.total,
      facets,
      collectedAt: new Date().toISOString(),
    };
  },
};
