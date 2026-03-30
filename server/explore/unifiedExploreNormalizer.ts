import type {
  ExploreResult,
  ExploreResultTag,
  ExploreSourceMeta,
  LegislativeMatterListItem,
  PoliticianListItem,
} from "@shared/api";
import type { PartySearchRecord } from "./partySearchClient";
import type { RegionRecord } from "./regionSearchClient";

function metadata(label: string, value: string | null | undefined) {
  return value ? { label, value } : null;
}

function cleanText(value: string | null | undefined) {
  if (!value) return null;
  const cleaned = value.replace(/^[^A-Za-zÀ-ÿ0-9]+/u, "").replace(/\s+/g, " ").trim();
  if (!cleaned || ["#NE", "NE", "N/D"].includes(cleaned.toUpperCase())) return null;
  return cleaned;
}

function collectMissingFields(fields: Array<[string, unknown]>) {
  return fields
    .filter(([, value]) => value === null || value === undefined || value === "")
    .map(([name]) => name);
}

export const sourceTransparencyService = {
  fromPolitician(item: PoliticianListItem, collectedAt: string): ExploreSourceMeta {
    return {
      nome:
        item.casa === "Câmara dos Deputados"
          ? "Câmara dos Deputados"
          : item.casa === "Senado Federal"
            ? "Senado Federal"
            : "Tribunal Superior Eleitoral",
      url:
        item.casa === "Câmara dos Deputados"
          ? "https://dadosabertos.camara.leg.br/"
          : item.casa === "Senado Federal"
            ? "https://dadosabertos.senado.leg.br/"
            : "https://www.tse.jus.br/eleicoes/estatisticas/repositorio-de-dados-eleitorais-1/repositorio-de-dados-eleitorais",
      tipo: "derivado_oficial",
      origem: "source",
      coletadoEm: collectedAt,
      atualizadoEm: null,
      idadeCacheSegundos: 0,
      observacao: "Resultado derivado de bases oficiais já integradas no portal.",
    };
  },
  fromIbge(collectedAt: string, ageSeconds: number, sourceUrl: string): ExploreSourceMeta {
    return {
      nome: "IBGE Localidades",
      url: sourceUrl,
      tipo: "api_oficial",
      origem: ageSeconds > 0 ? "cache" : "source",
      coletadoEm: collectedAt,
      atualizadoEm: null,
      idadeCacheSegundos: ageSeconds,
      observacao: "Consulta oficial do IBGE para estados e municípios.",
    };
  },
  derived(label: string, url: string | null, collectedAt: string, observacao: string): ExploreSourceMeta {
    return {
      nome: label,
      url,
      tipo: "derivado_oficial",
      origem: "source",
      coletadoEm: collectedAt,
      atualizadoEm: null,
      idadeCacheSegundos: 0,
      observacao,
    };
  },
};

export const unifiedExploreNormalizer = {
  politician(item: PoliticianListItem, collectedAt: string): ExploreResult {
    const title = cleanText(item.nome) ?? item.nome;
    const status = cleanText(item.statusAtual) ?? "indisponível";
    const summary = cleanText(item.resumo) ?? "Resumo indisponível.";
    const tags: ExploreResultTag[] = [
      { label: item.casa, tone: "muted" },
      ...(item.partido ? [{ label: item.partido }] : []),
      ...(item.estado ? [{ label: item.estado, tone: "muted" as const }] : []),
    ];

    return {
      id: `politician-${item.slug}`,
      tipo: "politician",
      titulo: title,
      subtitulo: item.cargo,
      descricao: summary,
      href: `/politicos/${item.slug}`,
      fonte: sourceTransparencyService.fromPolitician(item, collectedAt),
      atualizadoEm: null,
      completude: status !== "indisponível" && item.estado ? "completo" : item.estado || item.partido ? "parcial" : "minimo",
      camposAusentes: collectMissingFields([
        ["foto", item.fotoUrl],
        ["estado", item.estado],
        ["statusAtual", cleanText(item.statusAtual)],
      ]),
      tags,
      metadata: [
        metadata("Partido", item.partido),
        metadata("UF", item.estado),
        metadata("Casa", item.casa),
        metadata("Status", status),
      ].filter(Boolean) as Array<{ label: string; value: string }>,
    };
  },
  matter(item: LegislativeMatterListItem): ExploreResult {
    return {
      id: `matter-${item.id}`,
      tipo: "matter",
      titulo: item.codigoExibivel,
      subtitulo: item.ementaOficial ?? "Ementa indisponível",
      descricao: item.resumoFiel ?? "Resumo fiel indisponível na origem oficial.",
      href: `/votacoes/${item.id}`,
      fonte: {
        nome: item.fonte.nome,
        url: item.fonte.url,
        tipo: item.fonte.tipo,
        origem: item.fonte.origem,
        coletadoEm: item.fonte.coletadoEm,
        atualizadoEm: item.fonte.atualizadoEm,
        idadeCacheSegundos: item.fonte.idadeCacheSegundos,
        observacao: "Registro legislativo normalizado a partir de fonte oficial.",
      },
      atualizadoEm: item.atualizadoEm,
      completude: item.completude,
      camposAusentes: item.camposAusentes,
      tags: [
        { label: item.casa === "camara" ? "Câmara" : "Senado", tone: "muted" },
        ...(item.tipoMateria ? [{ label: item.tipoMateria }] : []),
        ...(item.situacaoAtual ? [{ label: item.situacaoAtual, tone: "default" as const }] : []),
      ],
      metadata: [
        metadata("Órgão", item.orgaoAtual),
        metadata("Última movimentação", item.dataUltimaMovimentacao),
        metadata("Resultado", item.resultadoVotacao),
      ].filter(Boolean) as Array<{ label: string; value: string }>,
    };
  },
  voting(item: LegislativeMatterListItem): ExploreResult {
    return {
      id: `voting-${item.id}`,
      tipo: "voting",
      titulo: item.codigoExibivel,
      subtitulo: item.resultadoVotacao ?? item.votacao?.resultado ?? "Votação registrada",
      descricao:
        item.ementaOficial ??
        item.resumoFiel ??
        "Registro de votação vinculado a matéria oficial.",
      href: `/votacoes/${item.id}`,
      fonte: {
        nome: item.fonte.nome,
        url: item.fonte.url,
        tipo: item.fonte.tipo,
        origem: item.fonte.origem,
        coletadoEm: item.fonte.coletadoEm,
        atualizadoEm: item.fonte.atualizadoEm,
        idadeCacheSegundos: item.fonte.idadeCacheSegundos,
        observacao: "Resultado de votação derivado da matéria oficial integrada.",
      },
      atualizadoEm: item.atualizadoEm,
      completude: item.votacao?.placar ? "completo" : "parcial",
      camposAusentes: collectMissingFields([
        ["resultado", item.resultadoVotacao ?? item.votacao?.resultado],
        ["placar", item.votacao?.placar?.total],
      ]),
      tags: [
        { label: item.casa === "camara" ? "Câmara" : "Senado", tone: "muted" },
        { label: "Votação" },
        ...(item.resultadoVotacao ? [{ label: item.resultadoVotacao, tone: "positive" as const }] : []),
      ],
      metadata: [
        metadata("Órgão", item.orgaoAtual),
        metadata("Data", item.dataUltimaMovimentacao ?? item.dataPrevistaAgenda),
        metadata(
          "Placar",
          item.votacao?.placar?.total
            ? `Sim ${item.votacao?.placar?.sim ?? "N/D"} • Não ${item.votacao?.placar?.nao ?? "N/D"}`
            : null,
        ),
      ].filter(Boolean) as Array<{ label: string; value: string }>,
    };
  },
  region(item: RegionRecord, collectedAt: string, ageSeconds: number, sourceUrl: string): ExploreResult {
    return {
      id: item.id,
      tipo: "region",
      titulo: item.nome,
      subtitulo:
        item.tipo === "estado"
          ? `Estado • ${item.uf ?? "indisponível"}`
          : `Município • ${item.uf ?? "indisponível"}`,
      descricao: item.regiao ? `Região ${item.regiao}.` : "Recorte geográfico oficial do IBGE.",
      href:
        item.tipo === "estado"
          ? `/radar-regional?estado=${encodeURIComponent(item.nome)}`
          : `/radar-regional?cidade=${encodeURIComponent(item.nome)}&estado=${encodeURIComponent(item.uf ?? "")}`,
      fonte: sourceTransparencyService.fromIbge(collectedAt, ageSeconds, sourceUrl),
      atualizadoEm: null,
      completude: item.uf && item.regiao ? "completo" : "parcial",
      camposAusentes: collectMissingFields([
        ["uf", item.uf],
        ["regiao", item.regiao],
      ]),
      tags: [
        { label: item.tipo === "estado" ? "Estado" : "Município", tone: "muted" },
        ...(item.uf ? [{ label: item.uf }] : []),
      ],
      metadata: [
        metadata("Recorte", item.tipo === "estado" ? "Estado" : "Município"),
        metadata("UF", item.uf),
        metadata("Região", item.regiao),
      ].filter(Boolean) as Array<{ label: string; value: string }>,
    };
  },
  party(item: PartySearchRecord, collectedAt: string): ExploreResult {
    return {
      id: item.id,
      tipo: "party",
      titulo: item.sigla,
      subtitulo: item.nome ?? "Nome completo indisponível",
      descricao: "Partido presente no conjunto oficial integrado de políticos e candidaturas públicas.",
      href: `/politicos?party=${encodeURIComponent(item.sigla)}`,
      fonte: sourceTransparencyService.derived(
        "TSE / Câmara / Senado",
        "https://www.tse.jus.br/eleicoes/estatisticas/repositorio-de-dados-eleitorais-1/repositorio-de-dados-eleitorais",
        collectedAt,
        "Resultado derivado de registros oficiais de filiação partidária já sincronizados no portal.",
      ),
      atualizadoEm: null,
      completude: item.nome ? "completo" : "parcial",
      camposAusentes: item.nome ? [] : ["nomePartido"],
      tags: [
        { label: "Partido", tone: "muted" },
        { label: `${item.representatives} representante(s)` },
      ],
      metadata: [
        metadata("Sigla", item.sigla),
        metadata("Representantes no recorte", String(item.representatives)),
        metadata("UFs", item.estados.join(", ")),
      ].filter(Boolean) as Array<{ label: string; value: string }>,
    };
  },
  committee(item: { id: string; nome: string; casa: string; total: number }, collectedAt: string): ExploreResult {
    return {
      id: item.id,
      tipo: "committee",
      titulo: item.nome,
      subtitulo: item.casa,
      descricao: "Órgão legislativo identificado nas matérias oficiais do recorte consultado.",
      href: `/votacoes?organ=${encodeURIComponent(item.nome)}${item.casa === "Câmara" ? "&house=camara" : item.casa === "Senado" ? "&house=senado" : ""}`,
      fonte: sourceTransparencyService.derived(
        item.casa,
        item.casa === "Câmara" ? "https://dadosabertos.camara.leg.br/" : "https://dadosabertos.senado.leg.br/",
        collectedAt,
        "Órgão derivado da listagem oficial de matérias e tramitações.",
      ),
      atualizadoEm: null,
      completude: "parcial",
      camposAusentes: [],
      tags: [
        { label: "Órgão", tone: "muted" },
        { label: `${item.total} ocorrência(s)` },
      ],
      metadata: [
        metadata("Casa", item.casa),
        metadata("Ocorrências no recorte", String(item.total)),
      ].filter(Boolean) as Array<{ label: string; value: string }>,
    };
  },
};
