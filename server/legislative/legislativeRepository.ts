import {
  LegislativeAgendaItem,
  LegislativeAgendaResponse,
  LegislativeAggregates,
  LegislativeListResponse,
  LegislativeMatterDetail,
  LegislativeMatterListItem,
  LegislativeSyncStatus,
} from "@shared/api";
import { getCached, setCached } from "./cache";
import { camaraAgendaClient, camaraClient, camaraVotingClient } from "./camaraClient";
import { legislativeNormalizer } from "./legislativeNormalizer";
import { senadoClient, senadoMateriasClient, senadoTramitacoesClient } from "./senadoClient";

const TTL_MS = 10 * 60 * 1000;

function nowIso() {
  return new Date().toISOString();
}

function startOfMonthIso() {
  const now = new Date();
  return new Date(now.getFullYear(), now.getMonth(), 1).toISOString().slice(0, 10);
}

function endOfMonthIso() {
  const now = new Date();
  return new Date(now.getFullYear(), now.getMonth() + 1, 0).toISOString().slice(0, 10);
}

function uniqueById<T extends { id: string }>(items: T[]) {
  return Array.from(new Map(items.map((item) => [item.id, item])).values());
}

function toArray<T>(value: T | T[] | null | undefined): T[] {
  if (!value) return [];
  return Array.isArray(value) ? value : [value];
}

function extractServiceUrl(detail: any, serviceName: string) {
  const services = toArray(detail?.DetalheMateria?.Materia?.OutrasInformacoes?.Servico);
  const match = services.find((service) => service?.NomeServico === serviceName);
  return match?.UrlServico ? String(match.UrlServico).replace("http://", "https://") : null;
}

function normalizeAgendaFromCamaraEvent(event: any, orgaos: any[], collectedAt: string, ageSeconds: number, origem: "source" | "cache"): LegislativeAgendaItem {
  return {
    id: `camara-evento-${event.id}`,
    casa: "camara",
    tipo: event.descricaoTipo ?? "Evento legislativo",
    descricao: event.descricao ?? event.descricaoTipo ?? "Evento oficial da Câmara",
    orgao: orgaos[0]?.sigla ?? null,
    dataHoraInicio: event.dataHoraInicio ?? null,
    dataHoraFim: event.dataHoraFim ?? null,
    situacao: event.situacao ?? null,
    materiasRelacionadas: [],
    fonte: {
      nome: "Câmara dos Deputados",
      casa: "camara",
      endpoint: "/eventos",
      url: event.uri ?? `https://dadosabertos.camara.leg.br/api/v2/eventos/${event.id}`,
      tipo: "api_oficial",
      coletadoEm: collectedAt,
      atualizadoEm: event.dataHoraInicio ?? null,
      origem,
      idadeCacheSegundos: ageSeconds,
    },
    linksOficiais: [
      event.uri ? { label: "Evento oficial", url: event.uri } : null,
    ].filter(Boolean) as Array<{ label: string; url: string }>,
  };
}

function buildAggregates(items: LegislativeMatterListItem[]): LegislativeAggregates {
  const recentBoundary = Date.now() - 72 * 60 * 60 * 1000;
  const countMap = (values: Array<string | null | undefined>) =>
    Array.from(
      values.reduce((map, value) => {
        const key = value || "Indisponível";
        map.set(key, (map.get(key) ?? 0) + 1);
        return map;
      }, new Map<string, number>()),
    ).map(([label, total]) => ({ label, total }));

  return {
    totalRegistros: items.length,
    emTramitacao: items.filter((item) => /tramit/i.test(item.situacaoAtual || "") || /tramit/i.test(item.etapaTramitacao || "")).length,
    pautadas: items.filter((item) => Boolean(item.dataPrevistaAgenda)).length,
    comVotacao: items.filter((item) => Boolean(item.votacao)).length,
    atualizadasRecentemente: items.filter((item) => {
      const value = item.dataUltimaMovimentacao || item.atualizadoEm;
      return value ? Date.parse(value) >= recentBoundary : false;
    }).length,
    distribuicaoPorCasa: countMap(items.map((item) => (item.casa === "camara" ? "Câmara" : "Senado"))),
    distribuicaoPorTipo: countMap(items.map((item) => item.tipoMateria)),
    distribuicaoPorStatus: countMap(items.map((item) => item.situacaoAtual)),
    ultimasAtualizacoes: [...items]
      .sort(
        (a, b) =>
          Date.parse(b.dataUltimaMovimentacao || b.atualizadoEm || "1970-01-01") -
          Date.parse(a.dataUltimaMovimentacao || a.atualizadoEm || "1970-01-01"),
      )
      .slice(0, 5),
  };
}

function buildSyncStatus(input: {
  camaraOk: boolean;
  senadoOk: boolean;
  camaraTime: string | null;
  senadoTime: string | null;
}): LegislativeSyncStatus {
  return {
    fontesAtivas: [
      {
        casa: "camara",
        nome: "Câmara dos Deputados",
        ativo: input.camaraOk,
        detalhe: input.camaraOk ? "Dados oficiais consultados com sucesso." : "Falha ou indisponibilidade na integração.",
        ultimaColeta: input.camaraTime,
      },
      {
        casa: "senado",
        nome: "Senado Federal",
        ativo: input.senadoOk,
        detalhe: input.senadoOk ? "Dados oficiais consultados com sucesso." : "Falha ou indisponibilidade na integração.",
        ultimaColeta: input.senadoTime,
      },
    ],
    ultimaAtualizacao: [input.camaraTime, input.senadoTime].filter(Boolean).sort().reverse()[0] ?? null,
    status: input.camaraOk && input.senadoOk ? "ok" : input.camaraOk || input.senadoOk ? "parcial" : "erro",
  };
}

function withCacheMetadata<T extends LegislativeMatterListItem>(item: T, ageSeconds: number): T {
  return {
    ...item,
    fonte: {
      ...item.fonte,
      origem: "cache",
      idadeCacheSegundos: ageSeconds,
    },
  };
}

function withCacheSyncStatus(status: LegislativeSyncStatus, ageSeconds: number): LegislativeSyncStatus {
  return {
    ...status,
    fontesAtivas: status.fontesAtivas.map((source) => ({
      ...source,
      detalhe: source.ativo ? `${source.detalhe} Resposta servida de cache temporário (${ageSeconds}s).` : source.detalhe,
    })),
  };
}

export const sourceTransparencyService = {
  describeMissingFields(item: LegislativeMatterListItem) {
    if (!item.camposAusentes.length) {
      return "Registro com boa cobertura de campos oficiais para a consulta atual.";
    }
    return `Campos ausentes na origem oficial para este registro: ${item.camposAusentes.join(", ")}.`;
  },
};

export const votingQueryService = {
  applyFilters(
    items: LegislativeMatterListItem[],
    filters: {
      search?: string;
      house?: string;
      type?: string;
      status?: string;
      organ?: string;
      votedRecently?: boolean;
      updatedRecently?: boolean;
      approved?: boolean;
      rejected?: boolean;
      author?: string;
      sort?: string;
    },
  ) {
    const normalizedSearch = (filters.search || "").toLowerCase();
    const boundary = Date.now() - 30 * 24 * 60 * 60 * 1000;

    let result = items.filter((item) => {
      if (filters.house && item.casa !== filters.house) return false;
      if (filters.type && (item.sigla || "").toLowerCase() !== filters.type.toLowerCase()) return false;
      if (filters.status && !(item.situacaoAtual || "").toLowerCase().includes(filters.status.toLowerCase())) return false;
      if (filters.organ && !(item.orgaoAtual || "").toLowerCase().includes(filters.organ.toLowerCase())) return false;
      if (filters.author) {
        const hasAuthor = item.autores.some((author) => author.nome.toLowerCase().includes(filters.author!.toLowerCase()));
        if (!hasAuthor) return false;
      }
      if (filters.votedRecently) {
        const date = item.dataUltimaMovimentacao || item.atualizadoEm;
        if (!item.votacao || !date || Date.parse(date) < boundary) return false;
      }
      if (filters.updatedRecently) {
        const date = item.dataUltimaMovimentacao || item.atualizadoEm;
        if (!date || Date.parse(date) < boundary) return false;
      }
      if (filters.approved && !(item.resultadoVotacao || "").toLowerCase().includes("aprov")) return false;
      if (filters.rejected && !(item.resultadoVotacao || "").toLowerCase().includes("reje")) return false;
      if (!normalizedSearch) return true;

      const haystack = [
        item.codigoExibivel,
        item.ementaOficial,
        item.resumoFiel,
        item.assuntoPrincipal,
        item.tipoMateria,
        item.orgaoAtual,
        item.situacaoAtual,
        item.autores.map((author) => author.nome).join(" "),
      ]
        .filter(Boolean)
        .join(" ")
        .toLowerCase();

      return haystack.includes(normalizedSearch);
    });

    const sort = filters.sort || "atividade";
    if (sort === "data") {
      result = result.sort(
        (a, b) => Date.parse(b.dataApresentacao || "1970-01-01") - Date.parse(a.dataApresentacao || "1970-01-01"),
      );
    } else if (sort === "atualizacao") {
      result = result.sort(
        (a, b) =>
          Date.parse(b.dataUltimaMovimentacao || b.atualizadoEm || "1970-01-01") -
          Date.parse(a.dataUltimaMovimentacao || a.atualizadoEm || "1970-01-01"),
      );
    } else {
      result = result.sort(
        (a, b) =>
          Date.parse(b.dataUltimaMovimentacao || b.atualizadoEm || "1970-01-01") -
          Date.parse(a.dataUltimaMovimentacao || a.atualizadoEm || "1970-01-01"),
      );
    }

    return result;
  },
};

export const legislativeRepository = {
  async list(filters: {
    search?: string;
    house?: string;
    type?: string;
    status?: string;
    organ?: string;
    votedRecently?: boolean;
    updatedRecently?: boolean;
    approved?: boolean;
    rejected?: boolean;
    author?: string;
    sort?: string;
    page?: number;
    pageSize?: number;
  }): Promise<LegislativeListResponse> {
    const cacheKey = `legislative:list:${JSON.stringify(filters)}`;
    const cached = getCached<LegislativeListResponse>(cacheKey);
    if (cached) {
      return {
        ...cached.value,
        items: cached.value.items.map((item) => withCacheMetadata(item, cached.ageSeconds)),
        aggregates: {
          ...cached.value.aggregates,
          ultimasAtualizacoes: cached.value.aggregates.ultimasAtualizacoes.map((item) =>
            withCacheMetadata(item, cached.ageSeconds),
          ),
        },
        syncStatus: withCacheSyncStatus(cached.value.syncStatus, cached.ageSeconds),
      };
    }

    const collectedAt = nowIso();
    let camaraItems: LegislativeMatterListItem[] = [];
    let senadoItems: LegislativeMatterListItem[] = [];
    let camaraOk = false;
    let senadoOk = false;
    let camaraTime: string | null = null;
    let senadoTime: string | null = null;

    try {
      const camaraList = await camaraClient.listProposicoes({
        search: filters.search,
        siglaTipo: filters.type,
        siglaUfAutor: undefined,
        siglaPartidoAutor: undefined,
        page: 1,
        pageSize: 24,
      });
      const proposicoes = camaraList?.dados ?? [];
      const normalized = await Promise.all(
        proposicoes.map(async (proposicao: any) => {
          const [detail, tramitacoes, votacoes] = await Promise.all([
            camaraClient.getProposicao(proposicao.id).catch(() => null),
            camaraClient.getTramitacoes(proposicao.id).catch(() => null),
            camaraVotingClient.getVotacoes(proposicao.id).catch(() => null),
          ]);
          return legislativeNormalizer.normalizeCamaraListItem({
            proposicao,
            detail,
            tramitacoes: tramitacoes?.dados ?? [],
            votacoes: votacoes?.dados ?? [],
            collectedAt,
            ageSeconds: 0,
            origem: "source",
          });
        }),
      );
      camaraItems = normalized;
      camaraOk = true;
      camaraTime = collectedAt;
    } catch (_error) {
      camaraOk = false;
    }

    try {
      const senadoList = await senadoMateriasClient.searchMaterias({
        termo: filters.search,
        sigla: filters.type,
        ano: new Date().getFullYear(),
        autor: filters.author,
        page: 1,
        pageSize: 24,
      });
      const normalized = await Promise.all(
        senadoList.items.map(async (materia: any) => {
          const detail = await senadoMateriasClient.getMateria(materia.Codigo).catch(() => null);
          const movimentacoesUrl = extractServiceUrl(detail, "MovimentacaoMateria");
          const relatoriasUrl = extractServiceUrl(detail, "RelatoriaMateria");
          const situacaoUrl = extractServiceUrl(detail, "SituacaoAtualMateria");
          const votacoesUrl = extractServiceUrl(detail, "VotacaoMateria");

          const [movimentacoes, relatorias, situacao, votacoes] = await Promise.all([
            movimentacoesUrl ? senadoTramitacoesClient.getMovimentacoes(movimentacoesUrl).catch(() => null) : null,
            relatoriasUrl ? senadoTramitacoesClient.getRelatorias(relatoriasUrl).catch(() => null) : null,
            situacaoUrl ? senadoTramitacoesClient.getSituacaoAtual(situacaoUrl).catch(() => null) : null,
            votacoesUrl ? senadoClient.getService(votacoesUrl).catch(() => null) : null,
          ]);

          return legislativeNormalizer.normalizeSenadoListItem({
            materia,
            detail,
            movimentacoes: toArray(movimentacoes?.MovimentacaoMateria?.Materia?.Movimentacoes?.Movimentacao),
            relatorias: toArray(relatorias?.RelatoriaMateria?.Materia?.Relatorias?.Relatoria),
            situacao: situacao?.SituacaoAtualMateria?.Materia?.SituacaoAtual ?? null,
            votacoes: toArray(votacoes?.VotacaoMateria?.Materia?.Votacoes?.Votacao),
            collectedAt,
            ageSeconds: 0,
            origem: "source",
          });
        }),
      );
      senadoItems = normalized;
      senadoOk = true;
      senadoTime = collectedAt;
    } catch (_error) {
      senadoOk = false;
    }

    const filtered = votingQueryService.applyFilters(uniqueById([...camaraItems, ...senadoItems]), filters);
    const page = Math.max(1, Number(filters.page || 1));
    const pageSize = Math.max(1, Math.min(50, Number(filters.pageSize || 18)));
    const start = (page - 1) * pageSize;
    const paged = filtered.slice(start, start + pageSize);
    const response: LegislativeListResponse = {
      items: paged,
      page,
      pageSize,
      total: filtered.length,
      totalPages: Math.max(1, Math.ceil(filtered.length / pageSize)),
      aggregates: buildAggregates(filtered),
      syncStatus: buildSyncStatus({ camaraOk, senadoOk, camaraTime, senadoTime }),
    };

    setCached(cacheKey, response, TTL_MS);
    return response;
  },

  async getAgenda(filters: { house?: string; dateFrom?: string; dateTo?: string }): Promise<LegislativeAgendaResponse> {
    const cacheKey = `legislative:agenda:${JSON.stringify(filters)}`;
    const cached = getCached<LegislativeAgendaResponse>(cacheKey);
    if (cached) {
      return {
        ...cached.value,
        items: cached.value.items.map((item) => ({
          ...item,
          fonte: {
            ...item.fonte,
            origem: "cache",
            idadeCacheSegundos: cached.ageSeconds,
          },
        })),
        syncStatus: withCacheSyncStatus(cached.value.syncStatus, cached.ageSeconds),
      };
    }

    const collectedAt = nowIso();
    let items: LegislativeAgendaItem[] = [];
    let camaraOk = false;
    let senadoOk = false;
    let camaraTime: string | null = null;
    let senadoTime: string | null = null;

    if (!filters.house || filters.house === "camara") {
      try {
        const eventos = await camaraAgendaClient.listEventos({
          page: 1,
          pageSize: 12,
          dataInicio: filters.dateFrom || startOfMonthIso(),
          dataFim: filters.dateTo || endOfMonthIso(),
        });
        const normalized = await Promise.all(
          (eventos?.dados ?? []).map(async (event: any) => {
            const orgaos = await camaraAgendaClient.getEventoOrgaos(event.id).catch(() => ({ dados: [] }));
            return normalizeAgendaFromCamaraEvent(event, orgaos?.dados ?? [], collectedAt, 0, "source");
          }),
        );
        items = items.concat(normalized);
        camaraOk = true;
        camaraTime = collectedAt;
      } catch (_error) {
        camaraOk = false;
      }
    }

    if (!filters.house || filters.house === "senado") {
      senadoOk = false;
    }

    const response = {
      items: items.sort(
        (a, b) =>
          Date.parse(a.dataHoraInicio || "9999-12-31") - Date.parse(b.dataHoraInicio || "9999-12-31"),
      ),
      syncStatus: buildSyncStatus({ camaraOk, senadoOk, camaraTime, senadoTime }),
    };
    setCached(cacheKey, response, TTL_MS);
    return response;
  },

  async getMatter(id: string): Promise<LegislativeMatterDetail | null> {
    const cacheKey = `legislative:detail:${id}`;
    const cached = getCached<LegislativeMatterDetail>(cacheKey);
    if (cached) {
      return {
        ...cached.value,
        fonte: {
          ...cached.value.fonte,
          origem: "cache",
          idadeCacheSegundos: cached.ageSeconds,
        },
        transparencia: {
          ...cached.value.transparencia,
          fontePrincipal: {
            ...cached.value.transparencia.fontePrincipal,
            origem: "cache",
            idadeCacheSegundos: cached.ageSeconds,
          },
          fontesRelacionadas: cached.value.transparencia.fontesRelacionadas.map((source) => ({
            ...source,
            origem: "cache",
            idadeCacheSegundos: cached.ageSeconds,
          })),
        },
      };
    }

    const [house, originalId] = id.split("-", 2);
    const collectedAt = nowIso();

    if (house === "camara") {
      const [detail, tramitacoes, votacoes, agenda] = await Promise.all([
        camaraClient.getProposicao(originalId),
        camaraClient.getTramitacoes(originalId).catch(() => ({ dados: [] })),
        camaraVotingClient.getVotacoes(originalId).catch(() => ({ dados: [] })),
        this.getAgenda({ house: "camara" }),
      ]);
      const listItem = legislativeNormalizer.normalizeCamaraListItem({
        proposicao: detail?.dados ?? { id: originalId },
        detail,
        tramitacoes: tramitacoes?.dados ?? [],
        votacoes: votacoes?.dados ?? [],
        collectedAt,
        ageSeconds: 0,
        origem: "source",
      });
      const response = legislativeNormalizer.buildDetailFromListItem(listItem, {
        cronologia: tramitacoes?.dados ?? [],
        agendaRelacionada: agenda.items.filter((item) =>
          item.descricao.toLowerCase().includes(listItem.codigoExibivel.toLowerCase()),
        ),
        transparenciaFontes: [listItem.fonte],
        observacoes: [
          sourceTransparencyService.describeMissingFields(listItem),
          "Dados exibidos exclusivamente a partir de serviços oficiais da Câmara dos Deputados.",
        ],
      });
      setCached(cacheKey, response, TTL_MS);
      return response;
    }

    if (house === "senado") {
      const detail = await senadoMateriasClient.getMateria(originalId).catch(() => null);
      if (!detail) return null;
      const movimentacoesUrl = extractServiceUrl(detail, "MovimentacaoMateria");
      const relatoriasUrl = extractServiceUrl(detail, "RelatoriaMateria");
      const situacaoUrl = extractServiceUrl(detail, "SituacaoAtualMateria");
      const votacoesUrl = extractServiceUrl(detail, "VotacaoMateria");
      const autoriaUrl = extractServiceUrl(detail, "AutoriaMateria");

      const [movimentacoes, relatorias, situacao, votacoes, autoria] = await Promise.all([
        movimentacoesUrl ? senadoTramitacoesClient.getMovimentacoes(movimentacoesUrl).catch(() => null) : null,
        relatoriasUrl ? senadoTramitacoesClient.getRelatorias(relatoriasUrl).catch(() => null) : null,
        situacaoUrl ? senadoTramitacoesClient.getSituacaoAtual(situacaoUrl).catch(() => null) : null,
        votacoesUrl ? senadoClient.getService(votacoesUrl).catch(() => null) : null,
        autoriaUrl ? senadoClient.getService(autoriaUrl).catch(() => null) : null,
      ]);

      const materia = {
        Codigo: originalId,
        DescricaoIdentificacao:
          detail?.DetalheMateria?.Materia?.IdentificacaoMateria?.DescricaoIdentificacaoMateria,
        Sigla: detail?.DetalheMateria?.Materia?.IdentificacaoMateria?.SiglaSubtipoMateria,
        Numero: detail?.DetalheMateria?.Materia?.IdentificacaoMateria?.NumeroMateria,
        Ano: detail?.DetalheMateria?.Materia?.IdentificacaoMateria?.AnoMateria,
        Ementa: detail?.DetalheMateria?.Materia?.DadosBasicosMateria?.EmentaMateria,
        Autor:
          toArray(autoria?.AutoriaMateria?.Materia?.Autores?.Autor)
            .map((author) => author?.NomeAutor)
            .filter(Boolean)
            .join(", ") || detail?.DetalheMateria?.Materia?.DadosBasicosMateria?.Autor,
        Data: detail?.DetalheMateria?.Materia?.DadosBasicosMateria?.DataApresentacao,
        SiglaComissao:
          detail?.DetalheMateria?.Materia?.IdentificacaoMateria?.SiglaComissaoRequerimento ?? null,
        UrlDetalheMateria: `https://legis.senado.leg.br/dadosabertos/materia/${originalId}`,
      };

      const listItem = legislativeNormalizer.normalizeSenadoListItem({
        materia,
        detail,
        movimentacoes: toArray(movimentacoes?.MovimentacaoMateria?.Materia?.Movimentacoes?.Movimentacao),
        relatorias: toArray(relatorias?.RelatoriaMateria?.Materia?.Relatorias?.Relatoria),
        situacao: situacao?.SituacaoAtualMateria?.Materia?.SituacaoAtual ?? null,
        votacoes: toArray(votacoes?.VotacaoMateria?.Materia?.Votacoes?.Votacao),
        collectedAt,
        ageSeconds: 0,
        origem: "source",
      });

      const response = legislativeNormalizer.buildDetailFromListItem(listItem, {
        cronologia: toArray(movimentacoes?.MovimentacaoMateria?.Materia?.Movimentacoes?.Movimentacao),
        agendaRelacionada: [],
        transparenciaFontes: [listItem.fonte],
        observacoes: [
          sourceTransparencyService.describeMissingFields(listItem),
          "Agenda oficial do Senado ainda nao foi integrada por endpoint aberto equivalente; por isso este bloco pode aparecer vazio.",
        ],
      });
      setCached(cacheKey, response, TTL_MS);
      return response;
    }

    return null;
  },
};
