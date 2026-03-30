import type { ExploreFilterState, ExploreResult } from "@shared/api";

function normalizeText(value: string) {
  return value
    .normalize("NFD")
    .replace(/[\u0300-\u036f]/g, "")
    .toLowerCase()
    .trim();
}

function includeByQuery(result: ExploreResult, query: string) {
  if (!query) return true;
  const haystack = normalizeText(
    [
      result.titulo,
      result.subtitulo ?? "",
      result.descricao ?? "",
      ...result.tags.map((tag) => tag.label),
      ...result.metadata.flatMap((item) => [item.label, item.value]),
    ].join(" "),
  );
  return haystack.includes(normalizeText(query));
}

export const exploreFilterService = {
  apply(results: ExploreResult[], filters: ExploreFilterState) {
    return results
      .filter((result) => (filters.entity === "all" ? true : result.tipo === filters.entity))
      .filter((result) => includeByQuery(result, filters.query))
      .filter((result) => {
        if (!filters.house) return true;
        return result.tags.some((tag) =>
          normalizeText(tag.label).includes(filters.house === "camara" ? "camara" : "senado"),
        );
      })
      .filter((result) => {
        if (!filters.party) return true;
        return result.metadata.some(
          (item) =>
            normalizeText(item.label) === "partido" &&
            normalizeText(item.value).includes(normalizeText(filters.party)),
        );
      })
      .filter((result) => {
        if (!filters.state) return true;
        return result.metadata.some(
          (item) =>
            normalizeText(item.label) === "uf" &&
            normalizeText(item.value).includes(normalizeText(filters.state)),
        );
      })
      .filter((result) => {
        if (!filters.organ) return true;
        return result.metadata.some(
          (item) =>
            normalizeText(item.label).includes("orgao") &&
            normalizeText(item.value).includes(normalizeText(filters.organ)),
        );
      })
      .filter((result) => {
        if (!filters.status) return true;
        return result.tags.some((tag) => normalizeText(tag.label).includes(normalizeText(filters.status)));
      })
      .filter((result) => {
        if (!filters.matterType) return true;
        return result.tags.some((tag) =>
          normalizeText(tag.label).includes(normalizeText(filters.matterType)),
        );
      })
      .filter((result) => {
        if (!filters.region) return true;
        return result.metadata.some(
          (item) =>
            normalizeText(item.label) === "regiao" &&
            normalizeText(item.value).includes(normalizeText(filters.region)),
        );
      })
      .filter((result) => {
        if (!filters.topic) return true;
        const needle = normalizeText(filters.topic);
        return (
          result.tags.some((tag) => normalizeText(tag.label).includes(needle)) ||
          (result.descricao ? normalizeText(result.descricao).includes(needle) : false) ||
          (result.subtitulo ? normalizeText(result.subtitulo).includes(needle) : false)
        );
      })
      .sort((left, right) => {
        if (filters.sort === "updated") {
          return (
            Date.parse(right.atualizadoEm ?? right.fonte.coletadoEm) -
            Date.parse(left.atualizadoEm ?? left.fonte.coletadoEm)
          );
        }
        if (filters.sort === "activity") {
          return right.metadata.length - left.metadata.length;
        }
        return left.titulo.localeCompare(right.titulo);
      });
  },
};
