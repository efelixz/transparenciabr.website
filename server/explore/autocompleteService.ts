import type { ExploreResult, ExploreSuggestionsResponse } from "@shared/api";

export const autocompleteService = {
  build(
    query: string,
    results: ExploreResult[],
    sync: ExploreSuggestionsResponse["sync"],
  ): ExploreSuggestionsResponse {
    const suggestions = results.slice(0, 10).map((result) => ({
      id: `${result.tipo}-${result.id}`,
      label: result.titulo,
      tipo: result.tipo,
      subtitulo: result.subtitulo,
      href: result.href,
      fonte: result.fonte,
    }));

    return {
      query,
      suggestions,
      sync,
    };
  },
};
