import type { LegislativeMatterListItem } from "@shared/api";

export const votingSearchClient = {
  fromMatterItems(items: LegislativeMatterListItem[]) {
    return items.filter(
      (item) =>
        Boolean(item.resultadoVotacao) ||
        Boolean(item.votacao?.resultado) ||
        (item.eventosRelevantes ?? []).some((event) => event.tipo?.toLowerCase().includes("vota")),
    );
  },
};
