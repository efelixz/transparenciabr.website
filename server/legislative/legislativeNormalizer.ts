import {
  LegislativeAgendaItem,
  LegislativeFieldConfidence,
  LegislativeHouse,
  LegislativeMatterDetail,
  LegislativeMatterListItem,
  LegislativePersonReference,
  LegislativeSourceReference,
  LegislativeVoteSummary,
} from "@shared/api";

function nowIso() {
  return new Date().toISOString();
}

function toArray<T>(value: T | T[] | null | undefined): T[] {
  if (!value) return [];
  return Array.isArray(value) ? value : [value];
}

function cleanText(value: string | null | undefined) {
  return value?.replace(/\s+/g, " ").trim() || null;
}

function buildConfidence(campo: string, value: unknown): LegislativeFieldConfidence {
  return {
    campo,
    nivel: value ? "alto" : "baixo",
    motivo: value ? "Campo disponível na fonte oficial." : "Campo ausente ou não retornado na fonte oficial.",
  };
}

function inferCompleteness(fields: Array<string | null | undefined>) {
  const missing = fields.filter((field) => !field).length;
  if (missing <= 2) return "completo" as const;
  if (missing <= 6) return "parcial" as const;
  return "minimo" as const;
}

function sourceRef(
  casa: LegislativeHouse,
  endpoint: string,
  url: string,
  collectedAt: string,
  updatedAt: string | null,
  ageSeconds: number,
  origem: "source" | "cache",
): LegislativeSourceReference {
  return {
    nome: casa === "camara" ? "Câmara dos Deputados" : "Senado Federal",
    casa,
    endpoint,
    url,
    tipo: "api_oficial",
    coletadoEm: collectedAt,
    atualizadoEm: updatedAt,
    idadeCacheSegundos: ageSeconds,
    origem,
  };
}

function normalizeCamaraVoteSummary(votacoesData: any[]): LegislativeVoteSummary | null {
  if (!votacoesData.length) return null;
  const latest = votacoesData[0];
  return {
    resultado: cleanText(latest?.aprovacao) ?? cleanText(latest?.descricao),
    resumo: cleanText(latest?.descricao),
    placar: {
      sim: latest?.votosFavor ?? null,
      nao: latest?.votosContra ?? null,
      abstencao: latest?.votosAbstencao ?? null,
      outros: latest?.votosOutros ?? null,
      total:
        latest?.votosFavor || latest?.votosContra || latest?.votosAbstencao || latest?.votosOutros
          ? (latest?.votosFavor ?? 0) +
            (latest?.votosContra ?? 0) +
            (latest?.votosAbstencao ?? 0) +
            (latest?.votosOutros ?? 0)
          : null,
    },
  };
}

export const legislativeNormalizer = {
  normalizeCamaraListItem(input: {
    proposicao: any;
    detail?: any;
    tramitacoes?: any[];
    votacoes?: any[];
    collectedAt: string;
    ageSeconds: number;
    origem: "source" | "cache";
  }): LegislativeMatterListItem {
    const detail = input.detail?.dados ?? input.proposicao;
    const status = detail?.statusProposicao ?? {};
    const tramitacoes = input.tramitacoes ?? [];
    const votacoes = input.votacoes ?? [];
    const latestMove = tramitacoes[0] ?? null;
    const linksOficiais = [
      detail?.uri ? { label: "Detalhe oficial da proposição", url: detail.uri } : null,
      detail?.urlInteiroTeor ? { label: "Inteiro teor", url: detail.urlInteiroTeor } : null,
    ].filter(Boolean) as Array<{ label: string; url: string }>;
    const autores = cleanText(detail?.nome || detail?.statusProposicao?.descricaoSituacao)
      ? []
      : [];
    const camposAusentes = [
      !detail?.ementa ? "ementaOficial" : null,
      !status?.siglaOrgao ? "orgaoAtual" : null,
      !detail?.dataApresentacao ? "dataApresentacao" : null,
      !latestMove?.dataHora ? "dataUltimaMovimentacao" : null,
    ].filter(Boolean) as string[];

    return {
      id: `camara-${detail.id}`,
      fonte: sourceRef(
        "camara",
        "/proposicoes",
        detail?.uri ?? "https://dadosabertos.camara.leg.br/api/v2/proposicoes",
        input.collectedAt,
        status?.dataHora ?? latestMove?.dataHora ?? detail?.dataApresentacao ?? null,
        input.ageSeconds,
        input.origem,
      ),
      idOriginal: String(detail.id),
      casa: "camara",
      tipoMateria: cleanText(detail?.descricaoTipo) ?? cleanText(detail?.siglaTipo),
      sigla: cleanText(detail?.siglaTipo),
      numero: detail?.numero ? String(detail.numero) : null,
      ano: detail?.ano ? String(detail.ano) : null,
      codigoExibivel: `${detail?.siglaTipo ?? "MAT"} ${detail?.numero ?? "N/D"}/${detail?.ano ?? "N/D"}`,
      ementaOficial: cleanText(detail?.ementa),
      resumoFiel: cleanText(detail?.ementa),
      assuntoPrincipal: cleanText(detail?.tema),
      subassuntos: [],
      autores,
      relator: null,
      partido: null,
      uf: null,
      orgaoAtual: cleanText(status?.siglaOrgao),
      situacaoAtual: cleanText(status?.descricaoSituacao),
      etapaTramitacao: cleanText(latestMove?.descricaoTramitacao),
      dataApresentacao: detail?.dataApresentacao ?? null,
      dataUltimaMovimentacao: latestMove?.dataHora ?? status?.dataHora ?? null,
      dataPrevistaAgenda: null,
      resultadoVotacao: normalizeCamaraVoteSummary(votacoes)?.resultado ?? null,
      votacao: normalizeCamaraVoteSummary(votacoes),
      eventosRelevantes: tramitacoes.slice(0, 4).map((item, index) => ({
        id: `camara-tramitacao-${detail.id}-${index}`,
        tipo: cleanText(item?.descricaoTramitacao) ?? "Tramitação",
        descricao: cleanText(item?.despacho) ?? cleanText(item?.descricaoSituacao) ?? "Movimentação oficial.",
        dataHora: item?.dataHora ?? null,
        orgao: cleanText(item?.siglaOrgao),
        url: item?.url ?? null,
      })),
      linksOficiais,
      coletadoEm: input.collectedAt,
      atualizadoEm: status?.dataHora ?? latestMove?.dataHora ?? detail?.dataApresentacao ?? null,
      completude: inferCompleteness([
        detail?.ementa,
        status?.siglaOrgao,
        detail?.dataApresentacao,
        latestMove?.dataHora,
      ]),
      camposAusentes,
      confiancaCampos: [
        buildConfidence("ementaOficial", detail?.ementa),
        buildConfidence("orgaoAtual", status?.siglaOrgao),
        buildConfidence("dataApresentacao", detail?.dataApresentacao),
        buildConfidence("votacao", votacoes.length ? "ok" : null),
      ],
    };
  },

  normalizeSenadoListItem(input: {
    materia: any;
    detail?: any;
    movimentacoes?: any[];
    relatorias?: any[];
    situacao?: any;
    votacoes?: any[];
    collectedAt: string;
    ageSeconds: number;
    origem: "source" | "cache";
  }): LegislativeMatterListItem {
    const base = input.materia;
    const detail = input.detail?.DetalheMateria?.Materia ?? null;
    const identificacao = detail?.IdentificacaoMateria ?? {};
    const basicos = detail?.DadosBasicosMateria ?? {};
    const decisao = detail?.DecisaoEDestino?.Decisao ?? {};
    const movimentacoes = input.movimentacoes ?? [];
    const relatorias = input.relatorias ?? [];
    const votacoes = input.votacoes ?? [];
    const latestMove = movimentacoes[0] ?? null;
    const latestRelator = relatorias[0] ?? null;
    const autores: LegislativePersonReference[] = cleanText(base?.Autor)
      ? [
          {
            nome: cleanText(base?.Autor) ?? "N/D",
            papel: "Autor",
            partido: null,
            uf: null,
          },
        ]
      : [];
    const voto = votacoes[0];
    const linksOficiais = [
      base?.UrlDetalheMateria
        ? { label: "Detalhe oficial da matéria", url: String(base.UrlDetalheMateria).replace("http://", "https://") }
        : null,
    ].filter(Boolean) as Array<{ label: string; url: string }>;
    const camposAusentes = [
      !basicos?.EmentaMateria && !base?.Ementa ? "ementaOficial" : null,
      !base?.Data && !basicos?.DataApresentacao ? "dataApresentacao" : null,
      !latestMove?.Data || !decisao?.Data ? "dataUltimaMovimentacao" : null,
      !identificacao?.DescricaoIdentificacaoMateria && !base?.DescricaoIdentificacao ? "codigoExibivel" : null,
    ].filter(Boolean) as string[];

    return {
      id: `senado-${base?.Codigo ?? identificacao?.CodigoMateria}`,
      fonte: sourceRef(
        "senado",
        "/materia",
        (base?.UrlDetalheMateria ?? `https://legis.senado.leg.br/dadosabertos/materia/${base?.Codigo}`).replace("http://", "https://"),
        input.collectedAt,
        latestMove?.Data ?? decisao?.Data ?? base?.Data ?? basicos?.DataApresentacao ?? null,
        input.ageSeconds,
        input.origem,
      ),
      idOriginal: String(base?.Codigo ?? identificacao?.CodigoMateria),
      casa: "senado",
      tipoMateria: cleanText(identificacao?.DescricaoSubtipoMateria) ?? cleanText(base?.Sigla),
      sigla: cleanText(base?.Sigla) ?? cleanText(identificacao?.SiglaSubtipoMateria),
      numero: cleanText(base?.Numero) ?? cleanText(identificacao?.NumeroMateria),
      ano: cleanText(base?.Ano) ?? cleanText(identificacao?.AnoMateria),
      codigoExibivel:
        cleanText(base?.DescricaoIdentificacao) ??
        cleanText(identificacao?.DescricaoIdentificacaoMateria) ??
        `${base?.Sigla ?? "MAT"} ${base?.Numero ?? "N/D"}/${base?.Ano ?? "N/D"}`,
      ementaOficial: cleanText(base?.Ementa) ?? cleanText(basicos?.EmentaMateria),
      resumoFiel: cleanText(base?.Ementa) ?? cleanText(basicos?.EmentaMateria),
      assuntoPrincipal: cleanText(basicos?.NaturezaMateria?.DescricaoNatureza),
      subassuntos: cleanText(basicos?.IndexacaoMateria)
        ? String(basicos.IndexacaoMateria)
            .split(",")
            .map((item) => cleanText(item))
            .filter(Boolean)
            .slice(0, 6) as string[]
        : [],
      autores,
      relator: latestRelator
        ? {
            nome: cleanText(latestRelator?.NomeParlamentar) ?? "N/D",
            papel: "Relator",
            partido: cleanText(latestRelator?.SiglaPartido),
            uf: cleanText(latestRelator?.UfParlamentar),
          }
        : null,
      partido: null,
      uf: null,
      orgaoAtual: cleanText(base?.SiglaComissao),
      situacaoAtual: cleanText(decisao?.Descricao) ?? cleanText(input.situacao?.DescricaoSituacao),
      etapaTramitacao: cleanText(latestMove?.DescricaoTramitacao),
      dataApresentacao: basicos?.DataApresentacao ?? base?.Data ?? null,
      dataUltimaMovimentacao: latestMove?.Data ?? decisao?.Data ?? null,
      dataPrevistaAgenda: null,
      resultadoVotacao: cleanText(voto?.DescricaoResultado),
      votacao: voto
        ? {
            resultado: cleanText(voto?.DescricaoResultado),
            resumo: cleanText(voto?.DescricaoVotacao),
            placar: {
              sim: voto?.Resultado?.VotosSim ? Number(voto.Resultado.VotosSim) : null,
              nao: voto?.Resultado?.VotosNao ? Number(voto.Resultado.VotosNao) : null,
              abstencao: voto?.Resultado?.Abstencoes ? Number(voto.Resultado.Abstencoes) : null,
              outros: null,
              total: voto?.Resultado?.TotalVotantes ? Number(voto.Resultado.TotalVotantes) : null,
            },
          }
        : null,
      eventosRelevantes: movimentacoes.slice(0, 4).map((item, index) => ({
        id: `senado-mov-${base?.Codigo}-${index}`,
        tipo: cleanText(item?.DescricaoTramitacao) ?? "Movimentação",
        descricao: cleanText(item?.TextoTramitacao) ?? cleanText(item?.DescricaoTramitacao) ?? "Movimentação oficial.",
        dataHora: item?.Data ?? null,
        orgao: cleanText(item?.SiglaLocal),
        url: null,
      })),
      linksOficiais,
      coletadoEm: input.collectedAt,
      atualizadoEm: latestMove?.Data ?? decisao?.Data ?? basicos?.DataApresentacao ?? null,
      completude: inferCompleteness([
        base?.DescricaoIdentificacao,
        basicos?.EmentaMateria || base?.Ementa,
        basicos?.DataApresentacao || base?.Data,
        latestMove?.Data || decisao?.Data,
      ]),
      camposAusentes,
      confiancaCampos: [
        buildConfidence("ementaOficial", base?.Ementa || basicos?.EmentaMateria),
        buildConfidence("orgaoAtual", base?.SiglaComissao),
        buildConfidence("dataApresentacao", basicos?.DataApresentacao || base?.Data),
        buildConfidence("votacao", voto ? "ok" : null),
      ],
    };
  },

  buildDetailFromListItem(
    item: LegislativeMatterListItem,
    extra: {
      cronologia?: any[];
      agendaRelacionada?: LegislativeAgendaItem[];
      transparenciaFontes?: LegislativeSourceReference[];
      observacoes?: string[];
    },
  ): LegislativeMatterDetail {
    const cronologia =
      extra.cronologia?.map((entry: any, index: number) => ({
        id: `${item.id}-cronologia-${index}`,
        tipo: cleanText(entry?.tipo) ?? cleanText(entry?.DescricaoTramitacao) ?? "Evento oficial",
        descricao:
          cleanText(entry?.descricao) ??
          cleanText(entry?.TextoTramitacao) ??
          cleanText(entry?.despacho) ??
          "Evento oficial sem descrição adicional.",
        dataHora: entry?.dataHora ?? entry?.Data ?? null,
        orgao: cleanText(entry?.orgao) ?? cleanText(entry?.SiglaLocal) ?? cleanText(entry?.siglaOrgao),
        url: entry?.url ?? null,
      })) ?? item.eventosRelevantes;

    return {
      ...item,
      cronologia,
      agendaRelacionada: extra.agendaRelacionada ?? [],
      transparencia: {
        fontePrincipal: item.fonte,
        fontesRelacionadas: extra.transparenciaFontes ?? [item.fonte],
        camposAusentes: item.camposAusentes,
        observacoes: extra.observacoes ?? [],
      },
    };
  },
};
