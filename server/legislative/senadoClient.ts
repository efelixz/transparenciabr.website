import axios from "axios";

const SENADO_API = "https://legis.senado.leg.br/dadosabertos";
const DEFAULT_HEADERS = {
  "User-Agent": "TransBrasil/1.0",
  Accept: "application/json",
};

async function get<T>(url: string, params?: Record<string, string | number | undefined | null>) {
  const response = await axios.get<T>(url.startsWith("http") ? url : `${SENADO_API}${url}`, {
    params,
    timeout: 25000,
    headers: DEFAULT_HEADERS,
  });
  return response.data;
}

export const senadoClient = {
  async searchMaterias(params: {
    termo?: string;
    sigla?: string;
    ano?: string | number;
    autor?: string;
    page?: number;
    pageSize?: number;
  }) {
    const data = await get<any>("/materia/pesquisa/lista", {
      termo: params.termo || undefined,
      sigla: params.sigla || undefined,
      ano: params.ano || undefined,
      autor: params.autor || undefined,
    });

    const materias = data?.PesquisaBasicaMateria?.Materias?.Materia;
    const list = Array.isArray(materias) ? materias : materias ? [materias] : [];
    const page = params.page ?? 1;
    const pageSize = params.pageSize ?? 20;
    const start = (page - 1) * pageSize;
    return {
      total: list.length,
      items: list.slice(start, start + pageSize),
      metadados: data?.PesquisaBasicaMateria?.Metadados ?? null,
    };
  },

  async getMateria(id: string | number) {
    return get<any>(`/materia/${id}`);
  },

  async getService(url: string) {
    return get<any>(url);
  },
};

export const senadoMateriasClient = {
  searchMaterias: senadoClient.searchMaterias,
  getMateria: senadoClient.getMateria,
};

export const senadoTramitacoesClient = {
  async getMovimentacoes(url: string) {
    return senadoClient.getService(url);
  },

  async getRelatorias(url: string) {
    return senadoClient.getService(url);
  },

  async getSituacaoAtual(url: string) {
    return senadoClient.getService(url);
  },
};
