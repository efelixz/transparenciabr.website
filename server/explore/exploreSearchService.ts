import type {
  ExploreCategoryShortcut,
  ExploreFilterState,
  ExploreHighlightSection,
  ExploreResponse,
  ExploreResult,
  ExploreResultType,
  ExploreSuggestionsResponse,
} from "@shared/api";
import { autocompleteService } from "./autocompleteService";
import { exploreFilterService } from "./exploreFilterService";
import { matterSearchClient } from "./matterSearchClient";
import { partySearchClient } from "./partySearchClient";
import { politicianSearchClient } from "./politicianSearchClient";
import { regionSearchClient } from "./regionSearchClient";
import { unifiedExploreNormalizer } from "./unifiedExploreNormalizer";
import { votingSearchClient } from "./votingSearchClient";
import { classificarCobertura } from "@shared/estado-base";

function uniqueValues(values: string[]) {
  return [...new Set(values.filter(Boolean))].sort((left, right) => left.localeCompare(right));
}

function politicianProminence(result: ExploreResult) {
  const role = `${result.subtitulo ?? ""} ${result.descricao ?? ""}`.toLowerCase();
  if (role.includes("presidente")) return 100;
  if (role.includes("governador")) return 90;
  if (role.includes("senador")) return 85;
  if (role.includes("deputado federal")) return 80;
  if (role.includes("prefeito")) return 70;
  if (role.includes("deputado estadual")) return 60;
  if (role.includes("vereador")) return 40;
  return 20;
}

function toGroupTitle(type: ExploreResultType) {
  switch (type) {
    case "politician":
      return "Políticos";
    case "matter":
      return "Matérias";
    case "voting":
      return "Votações";
    case "region":
      return "Regiões";
    case "party":
      return "Partidos";
    case "committee":
      return "Órgãos e comissões";
    default:
      return "Resultados";
  }
}

function buildShortcuts(results: ExploreResult[]): ExploreCategoryShortcut[] {
  const types: Array<{ id: ExploreResultType; label: string; description: string; href: string }> = [
    { id: "politician", label: "Políticos", description: "Perfis públicos e dossiês", href: "/politicos" },
    { id: "voting", label: "Votações", description: "Placares, matérias e agenda", href: "/votacoes" },
    { id: "region", label: "Regiões", description: "Estados e municípios oficiais", href: "/radar-regional" },
    { id: "party", label: "Partidos", description: "Siglas presentes no recorte", href: "/explorar?entity=party" },
    { id: "committee", label: "Comissões", description: "Órgãos legislativos ativos", href: "/explorar?entity=committee" },
    { id: "matter", label: "Temas e matérias", description: "Projetos e proposições", href: "/explorar?entity=matter" },
  ];

  return types.map((shortcut) => ({
    ...shortcut,
    count: results.filter((item) => item.tipo === shortcut.id).length || null,
  }));
}

function buildHighlights(allResults: ExploreResult[]): ExploreHighlightSection[] {
  return [
    {
      id: "recent-matters",
      titulo: "Matérias recentes",
      descricao: "Últimas matérias oficiais no recorte integrado desta consulta.",
      items: allResults.filter((item) => item.tipo === "matter").slice(0, 4),
    },
    {
      id: "recent-votes",
      titulo: "Votações registradas",
      descricao: "Resultados de votação efetivamente localizados nas fontes legislativas oficiais.",
      items: allResults.filter((item) => item.tipo === "voting").slice(0, 4),
    },
    {
      id: "regions",
      titulo: "Recortes territoriais disponíveis",
      descricao: "Estados e municípios oficiais do IBGE já conectados para navegação regional.",
      items: allResults.filter((item) => item.tipo === "region").slice(0, 4),
    },
  ].filter((section) => section.items.length > 0);
}

function paginate<T>(items: T[], page: number, pageSize: number) {
  const safePage = Math.max(1, page);
  const safePageSize = Math.max(6, Math.min(48, pageSize));
  const start = (safePage - 1) * safePageSize;
  return {
    page: safePage,
    pageSize: safePageSize,
    total: items.length,
    totalPages: Math.max(1, Math.ceil(items.length / safePageSize)),
    items: items.slice(start, start + safePageSize),
  };
}

function buildGroups(results: ExploreResult[]) {
  const grouped = new Map<ExploreResultType, ExploreResult[]>();
  for (const result of results) {
    const bucket = grouped.get(result.tipo) ?? [];
    bucket.push(result);
    grouped.set(result.tipo, bucket);
  }

  return [...grouped.entries()].map(([tipo, items]) => ({
    tipo,
    titulo: toGroupTitle(tipo),
    total: items.length,
    items,
  }));
}

function buildCommitteeResults(matterResults: ExploreResult[]) {
  const counts = new Map<string, { nome: string; casa: string; total: number }>();
  for (const result of matterResults) {
    const organ = result.metadata.find((item) => item.label === "Órgão")?.value;
    if (!organ || organ === "indisponível") continue;
    const house = result.tags.some((tag) => tag.label === "Câmara") ? "Câmara" : "Senado";
    const key = `${house}:${organ}`;
    const existing = counts.get(key) ?? { nome: organ, casa: house, total: 0 };
    existing.total += 1;
    counts.set(key, existing);
  }

  return [...counts.entries()]
    .map(([key, value]) =>
      unifiedExploreNormalizer.committee({ id: `committee-${key}`, ...value }, new Date().toISOString()),
    )
    .slice(0, 10);
}

function buildSync(sources: ExploreResponse["sync"]["sources"]): ExploreResponse["sync"] {
  // Fonte não acionada para o filtro não é falha: status só sobre as acionadas.
  const acionadas = sources.filter((source) => source.acionada);
  const status = acionadas.length > 0 && acionadas.every((source) => source.active)
    ? "ok"
    : acionadas.some((source) => source.active)
      ? "partial"
      : "error";
  const updatedAt = sources
    .map((source) => source.updatedAt)
    .filter(Boolean)
    .sort();
  const latest = updatedAt.length > 0 ? updatedAt[updatedAt.length - 1] : null;

  return { status, updatedAt: latest, sources };
}

export const exploreSearchService = {
  async search(filters: ExploreFilterState): Promise<ExploreResponse> {
    const shouldLoadPoliticians =
      filters.entity === "all" || filters.entity === "politician" || filters.entity === "party";
    const shouldLoadLegislative =
      filters.entity === "all" ||
      filters.entity === "matter" ||
      filters.entity === "voting" ||
      filters.entity === "committee";
    const shouldLoadRegions = filters.entity === "all" || filters.entity === "region";

    const settled = await Promise.allSettled([
      shouldLoadPoliticians
        ? politicianSearchClient.search({
            query: filters.query,
            party: filters.party || undefined,
            state: filters.state || undefined,
            house: filters.house || undefined,
            pageSize: 18,
          })
        : Promise.resolve(null),
      shouldLoadLegislative
        ? matterSearchClient.search({
            query: filters.query,
            house: filters.house || undefined,
            status: filters.status || undefined,
            organ: filters.organ || undefined,
            type: filters.matterType || undefined,
            sort:
              filters.sort === "updated"
                ? "atualizacao"
                : filters.sort === "activity"
                  ? "atividade"
                  : "data",
            pageSize: 36,
          })
        : Promise.resolve(null),
      shouldLoadRegions
        ? regionSearchClient.search(filters.query, filters.state || undefined, 12)
        : Promise.resolve(null),
    ]);

    const politicianPayload = settled[0].status === "fulfilled" ? settled[0].value : null;
    const legislativePayload = settled[1].status === "fulfilled" ? settled[1].value : null;
    const regionPayload = settled[2].status === "fulfilled" ? settled[2].value : null;

    const sync = buildSync([
      {
        id: "politicians",
        label: "Políticos oficiais",
        acionada: shouldLoadPoliticians,
        active: Boolean(politicianPayload),
        detail: politicianPayload
          ? "Dados públicos integrados de Câmara, Senado e TSE."
          : settled[0].status === "rejected"
            ? settled[0].reason?.message ?? "Falha ao consultar políticos."
            : "Consulta não acionada para este filtro.",
        updatedAt: politicianPayload?.collectedAt ?? null,
      },
      {
        id: "legislative",
        label: "Legislativo oficial",
        acionada: shouldLoadLegislative,
        active: Boolean(legislativePayload),
        detail: legislativePayload
          ? "Matérias e votações oficiais da Câmara e do Senado."
          : settled[1].status === "rejected"
            ? settled[1].reason?.message ?? "Falha ao consultar legislativo."
            : "Consulta não acionada para este filtro.",
        updatedAt: legislativePayload?.syncStatus.ultimaAtualizacao ?? null,
      },
      {
        id: "ibge",
        label: "IBGE Localidades",
        acionada: shouldLoadRegions,
        active: Boolean(regionPayload),
        detail: regionPayload
          ? "Estados e municípios oficiais para navegação regional."
          : settled[2].status === "rejected"
            ? settled[2].reason?.message ?? "Falha ao consultar IBGE."
            : "Consulta não acionada para este filtro.",
        updatedAt: regionPayload?.collectedAt ?? null,
      },
    ]);

    const politicianResults = (politicianPayload?.items ?? [])
      .map((item) =>
        unifiedExploreNormalizer.politician(item, politicianPayload?.collectedAt ?? new Date().toISOString()),
      )
      .sort((left, right) => politicianProminence(right) - politicianProminence(left));
    const matterResults = (legislativePayload?.items ?? []).map((item) =>
      unifiedExploreNormalizer.matter(item),
    );
    const votingResults = (legislativePayload?.items
      ? votingSearchClient.fromMatterItems(legislativePayload.items)
      : []
    ).map((item) => unifiedExploreNormalizer.voting(item));
    const regionResults = (regionPayload?.items ?? []).map((item) =>
      unifiedExploreNormalizer.region(
        item,
        regionPayload?.collectedAt ?? new Date().toISOString(),
        regionPayload?.ageSeconds ?? 0,
        regionPayload?.sourceUrl ?? "https://servicodados.ibge.gov.br/api/v1/localidades/estados",
      ),
    );
    const partyResults = politicianPayload
      ? partySearchClient
          .searchFromPoliticians(politicianPayload.items, filters.query, 12)
          .map((item) => unifiedExploreNormalizer.party(item, politicianPayload.collectedAt))
      : [];
    const committeeResults = buildCommitteeResults(matterResults).filter((result) =>
      !filters.query || result.titulo.toLowerCase().includes(filters.query.toLowerCase()),
    );

    const allResults = exploreFilterService.apply(
      [
        ...politicianResults,
        ...matterResults,
        ...votingResults,
        ...regionResults,
        ...partyResults,
        ...committeeResults,
      ],
      filters,
    );

    const paged = paginate(allResults, filters.page, filters.pageSize);
    const groupedResults =
      filters.entity === "all"
        ? buildGroups(allResults).map((group) => ({
            ...group,
            items: group.items.slice(0, 4),
          }))
        : buildGroups(paged.items);
    const highlights = buildHighlights([
      ...matterResults,
      ...votingResults,
      ...regionResults,
      ...politicianResults.slice(0, 4),
      ...partyResults.slice(0, 4),
    ]);
    const shortcuts = buildShortcuts(allResults);
    const topics = uniqueValues(
      [...matterResults, ...votingResults]
        .flatMap((result) => [...result.tags.map((tag) => tag.label), result.subtitulo ?? ""])
        .filter((value) => value && value.length >= 3)
        .slice(0, 40),
    );
    const organs = uniqueValues(
      matterResults
        .map((result) => result.metadata.find((item) => item.label === "Órgão")?.value ?? "")
        .filter(Boolean),
    );

    const filtroAtivo = Boolean(
      filters.query || filters.entity !== "all" || filters.house || filters.party ||
      filters.state || filters.region || filters.status || filters.topic ||
      filters.organ || filters.matterType,
    );
    const cobertura = classificarCobertura({
      rotulo: "resultados oficiais no Explorar",
      // Total antes dos filtros locais; a base completa não é conhecida aqui
      // (as fontes já recebem parte da busca), então sem filtro ativo e sem
      // registros o estado é base_vazia, e com filtro é filtro_sem_resultado.
      totalNaBase: filtroAtivo ? null : allResults.length,
      totalNoRecorte: allResults.length,
      filtroAtivo,
      coletaFalhou: sync.status === "error",
      coletaParcial: sync.status === "partial",
      coletadoEm: sync.updatedAt,
      oQueFalta: "a coleta das fontes oficiais responder nesta consulta",
    });

    return {
      query: filters.query,
      page: filters.entity === "all" ? 1 : paged.page,
      pageSize: filters.entity === "all" ? filters.pageSize : paged.pageSize,
      total: allResults.length,
      totalPages: filters.entity === "all" ? 1 : paged.totalPages,
      groups: groupedResults,
      highlights,
      shortcuts,
      facets: {
        parties: politicianPayload?.facets.parties ?? [],
        states: politicianPayload?.facets.states ?? [],
        houses: [
          { value: "camara", label: "Câmara" },
          { value: "senado", label: "Senado" },
        ],
        resultTypes: [
          { value: "politician", label: "Políticos" },
          { value: "matter", label: "Matérias" },
          { value: "voting", label: "Votações" },
          { value: "region", label: "Regiões" },
          { value: "party", label: "Partidos" },
          { value: "committee", label: "Órgãos" },
        ],
        topics,
        organs,
      },
      sync,
      cobertura,
    };
  },
  async suggest(filters: ExploreFilterState): Promise<ExploreSuggestionsResponse> {
    const response = await this.search({
      ...filters,
      page: 1,
      pageSize: 10,
    });
    const flat = response.groups.flatMap((group) => group.items);
    return autocompleteService.build(filters.query, flat, response.sync);
  },
};
