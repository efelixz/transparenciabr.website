import type { LegislativeListResponse } from "@shared/api";
import { legislativeRepository } from "../legislative/legislativeRepository";

export interface MatterSearchParams {
  query?: string;
  house?: string;
  status?: string;
  organ?: string;
  type?: string;
  author?: string;
  sort?: string;
  pageSize?: number;
}

export const matterSearchClient = {
  async search(params: MatterSearchParams): Promise<LegislativeListResponse> {
    return legislativeRepository.list({
      search: params.query ?? "",
      house: params.house,
      type: params.type,
      status: params.status,
      organ: params.organ,
      author: params.author,
      sort: params.sort ?? "atividade",
      page: 1,
      pageSize: params.pageSize ?? 36,
    });
  },
};
