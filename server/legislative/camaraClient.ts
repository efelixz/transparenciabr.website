import axios from "axios";

const CAMARA_API = "https://dadosabertos.camara.leg.br/api/v2";
const DEFAULT_HEADERS = {
  "User-Agent": "TransBrasil/1.0",
  Accept: "application/json",
};

async function get<T>(path: string, params?: Record<string, string | number | undefined | null>) {
  // Host é fixo; o teto e o redirect preso ao mesmo host evitam que uma
  // resposta/redirect anômalo da fonte vire download sem limite ou SSRF.
  const response = await axios.get<T>(`${CAMARA_API}${path}`, {
    params,
    timeout: 25000,
    headers: DEFAULT_HEADERS,
    maxContentLength: 10 * 1024 * 1024,
    maxBodyLength: 10 * 1024 * 1024,
    maxRedirects: 3,
    proxy: false,
    beforeRedirect: (options: { href?: string }) => {
      const target = options.href ? new URL(options.href) : null;
      if (!target || target.protocol !== "https:" || target.hostname !== "dadosabertos.camara.leg.br") {
        throw new Error("Redirect da Câmara fora do host oficial.");
      }
    },
  });
  return response.data;
}

export const camaraClient = {
  async listProposicoes(params: {
    search?: string;
    siglaTipo?: string;
    siglaUfAutor?: string;
    siglaPartidoAutor?: string;
    page?: number;
    pageSize?: number;
    dataInicio?: string;
    dataFim?: string;
  }) {
    return get<any>("/proposicoes", {
      itens: params.pageSize ?? 20,
      pagina: params.page ?? 1,
      ordem: "DESC",
      ordenarPor: "id",
      keywords: params.search || undefined,
      siglaTipo: params.siglaTipo || undefined,
      siglaUfAutor: params.siglaUfAutor || undefined,
      siglaPartidoAutor: params.siglaPartidoAutor || undefined,
      dataApresentacaoInicio: params.dataInicio || undefined,
      dataApresentacaoFim: params.dataFim || undefined,
    });
  },

  async getProposicao(id: string | number) {
    return get<any>(`/proposicoes/${id}`);
  },

  async getTramitacoes(id: string | number) {
    return get<any>(`/proposicoes/${id}/tramitacoes`);
  },

  async getVotacoes(id: string | number) {
    return get<any>(`/proposicoes/${id}/votacoes`);
  },

  async getVotacao(votacaoId: string | number) {
    return get<any>(`/votacoes/${votacaoId}`);
  },

  async listEventos(params: {
    page?: number;
    pageSize?: number;
    dataInicio?: string;
    dataFim?: string;
  }) {
    return get<any>("/eventos", {
      itens: params.pageSize ?? 20,
      pagina: params.page ?? 1,
      ordem: "ASC",
      ordenarPor: "dataHoraInicio",
      dataInicio: params.dataInicio || undefined,
      dataFim: params.dataFim || undefined,
    });
  },

  async getEvento(id: string | number) {
    return get<any>(`/eventos/${id}`);
  },

  async getEventoOrgaos(id: string | number) {
    return get<any>(`/eventos/${id}/orgaos`);
  },
};

export const camaraAgendaClient = {
  listEventos: camaraClient.listEventos,
  getEvento: camaraClient.getEvento,
  getEventoOrgaos: camaraClient.getEventoOrgaos,
};

export const camaraVotingClient = {
  getVotacoes: camaraClient.getVotacoes,
  getVotacao: camaraClient.getVotacao,
};
