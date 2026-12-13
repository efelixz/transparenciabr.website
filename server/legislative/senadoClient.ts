import axios from "axios";

const SENADO_API = "https://legis.senado.leg.br/dadosabertos";
const DEFAULT_HEADERS = {
  "User-Agent": "TransBrasil/1.0",
  Accept: "application/json",
};

/**
 * getService recebe UrlServico vinda da resposta do próprio Senado
 * (dado externo): sem allowlist, um valor envenenado apontava o servidor
 * para IP privado/metadata (SSRF). Só https em *.senado.leg.br:443,
 * inclusive nos redirects.
 */
export function assertSenadoServiceUrl(rawUrl: string): string {
  let parsed: URL;
  try {
    parsed = new URL(rawUrl);
  } catch {
    throw new Error("URL de serviço do Senado inválida.");
  }
  const host = parsed.hostname.toLowerCase();
  if (
    parsed.protocol !== "https:" ||
    parsed.username ||
    parsed.password ||
    (parsed.port && parsed.port !== "443") ||
    !(host === "senado.leg.br" || host.endsWith(".senado.leg.br"))
  ) {
    throw new Error("URL de serviço fora da allowlist do Senado.");
  }
  return parsed.toString();
}

async function get<T>(url: string, params?: Record<string, string | number | undefined | null>) {
  const target = url.startsWith("http") ? assertSenadoServiceUrl(url) : `${SENADO_API}${url}`;
  const response = await axios.get<T>(target, {
    params,
    timeout: 25000,
    headers: DEFAULT_HEADERS,
    maxContentLength: 10 * 1024 * 1024,
    maxBodyLength: 10 * 1024 * 1024,
    maxRedirects: 3,
    proxy: false,
    beforeRedirect: (options: { href?: string }) => {
      if (options.href) assertSenadoServiceUrl(options.href);
    },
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
