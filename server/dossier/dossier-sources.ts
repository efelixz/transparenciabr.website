/**
 * Estratégias de busca em múltiplas fontes de dados públicos
 * Sistema agressivo de resolução de dados para políticos
 */

import { escapeSparqlStringLiteral } from "../security/sparql";
import axios, { AxiosInstance } from "axios";
import { assertRedirectStaysPublicHttps } from "../security/safeUrl";

const HTTP_CLIENT = axios.create({
  timeout: 10000,
  maxContentLength: 10 * 1024 * 1024,
  maxBodyLength: 10 * 1024 * 1024,
  maxRedirects: 3,
  proxy: false,
  beforeRedirect: assertRedirectStaysPublicHttps,
  headers: {
    "User-Agent": "TransBrasil/1.0 (contato: dados-publicos)",
  },
});

// ============================================================================
// TIPOS
// ============================================================================

export interface SourceSearchResult {
  found: boolean;
  field: string;
  value: string | null;
  source: string;
  sourceUrl: string | null;
  method: "regex" | "parsing" | "api" | "html";
  confidence: number; // 0-1
  raw: any;
}

export interface SourceAttempt {
  field: string;
  query: string;
  source: string;
  sourceUrl: string | null;
  method: string;
  found: boolean;
  value: string | null;
  error?: string;
  confidence: number;
  timestamp: string;
}

// ============================================================================
// FONTES OFICIAIS - BRASIL
// ============================================================================

export const OfficialBrazilianSources = {
  /**
   * Câmara dos Deputados API
   * Busca informações de deputados federais
   */
  async searchCamara(
    politicianName: string,
    onlyActive = true
  ): Promise<SourceAttempt[]> {
    const attempts: SourceAttempt[] = [];

    try {
      const response = await HTTP_CLIENT.get(
        "https://dadosabertos.camara.leg.br/api/v2/deputados",
        {
          params: {
            nome: politicianName,
            ordem: "ASC",
            ordenarPor: "nome",
          },
        }
      );

      const data = response.data;

      if (data?.dados && data.dados.length > 0) {
        const deputy = data.dados[0];

        const fields = [
          { field: "email", value: deputy.email },
          { field: "site", value: deputy.ultimoStatus?.urlPaginaParlamentar },
          { field: "partido", value: deputy.ultimoStatus?.siglaPartido },
          { field: "estado", value: deputy.ultimoStatus?.siglaUf },
          { field: "gabinete_telefone", value: deputy.ultimoStatus?.telefone },
        ];

        for (const { field, value } of fields) {
          if (value) {
            attempts.push({
              field,
              query: politicianName,
              source: "camara_api",
              sourceUrl: `https://dadosabertos.camara.leg.br/api/v2/deputados/${deputy.id}`,
              method: "api",
              found: true,
              value: String(value),
              confidence: 0.95,
              timestamp: new Date().toISOString(),
            });
          }
        }
      }
    } catch (error) {
      attempts.push({
        field: "multiplo",
        query: politicianName,
        source: "camara_api",
        sourceUrl: "https://dadosabertos.camara.leg.br/api/v2/deputados",
        method: "api",
        found: false,
        value: null,
        error: error instanceof Error ? error.message : "Unknown error",
        confidence: 0,
        timestamp: new Date().toISOString(),
      });
    }

    return attempts;
  },

  /**
   * Senado do Brasil API
   * Busca informações de senadores
   */
  async searchSenado(politicianName: string): Promise<SourceAttempt[]> {
    const attempts: SourceAttempt[] = [];

    try {
      // Busca no Senado
      const response = await HTTP_CLIENT.get(
        "https://legis.senado.leg.br/dadosabertos/senador/lista/atual"
      );

      const rawParlamentares = response.data?.ListaParlamentarEmExercicio?.Parlamentares?.Parlamentar
        ?? response.data?.ListaParlamentarEmExercicio?.Parlamentares
        ?? [];
      const senators = Array.isArray(rawParlamentares) ? rawParlamentares : [rawParlamentares].filter(Boolean);
      const normalizedQuery = politicianName.toLowerCase();
      const matches = senators.filter((s: any) => {
        const parlamentar = s?.IdentificacaoParlamentar ?? s;
        const nomeParlamentar = String(
          parlamentar?.NomeParlamentar ?? parlamentar?.NomeCompletoParlamentar ?? "",
        ).toLowerCase();
        return nomeParlamentar.includes(normalizedQuery);
      });

      for (const senator of matches) {
        const parlamentar = senator?.IdentificacaoParlamentar ?? senator;
        const codigo = parlamentar?.CodigoParlamentar ?? senator?.CodigoParlamentar ?? null;
        const profileUrl = codigo
          ? `https://legis.senado.leg.br/dadosabertos/senador/${codigo}`
          : "https://legis.senado.leg.br/dadosabertos/senador/lista/atual";

        if (parlamentar?.EmailParlamentar) {
            attempts.push({
              field: "email",
              query: politicianName,
              source: "senado_api",
              sourceUrl: profileUrl,
              method: "api",
              found: true,
              value: parlamentar.EmailParlamentar,
              confidence: 0.95,
              timestamp: new Date().toISOString(),
            });
        }

        if (parlamentar?.SiglaSexo) {
            attempts.push({
              field: "genero",
              query: politicianName,
              source: "senado_api",
              sourceUrl: profileUrl,
              method: "api",
              found: true,
              value: parlamentar.SiglaSexo === "F" ? "Feminino" : "Masculino",
              confidence: 0.98,
              timestamp: new Date().toISOString(),
            });
        }

        if (parlamentar?.UrlPaginaParlamentar) {
          attempts.push({
            field: "site",
            query: politicianName,
            source: "senado_api",
            sourceUrl: profileUrl,
            method: "api",
            found: true,
            value: parlamentar.UrlPaginaParlamentar,
            confidence: 0.92,
            timestamp: new Date().toISOString(),
          });
        }

        if (parlamentar?.UfParlamentar) {
          attempts.push({
            field: "estado",
            query: politicianName,
            source: "senado_api",
            sourceUrl: profileUrl,
            method: "api",
            found: true,
            value: parlamentar.UfParlamentar,
            confidence: 0.92,
            timestamp: new Date().toISOString(),
          });
        }
      }
    } catch (error) {
      attempts.push({
        field: "multiplo",
        query: politicianName,
        source: "senado_api",
        sourceUrl: "https://legis.senado.leg.br/dadosabertos/senador/lista/atual",
        method: "api",
        found: false,
        value: null,
        error: error instanceof Error ? error.message : "Unknown error",
        confidence: 0,
        timestamp: new Date().toISOString(),
      });
    }

    return attempts;
  },

  /**
   * TSE - Tribunal Superior Eleitoral
   * Candidatos e resultados eleitorais
   */
  async searchTSE(
    cpf: string | null,
    fullName: string | null
  ): Promise<SourceAttempt[]> {
    const attempts: SourceAttempt[] = [];

    if (!cpf && !fullName) return attempts;

    try {
      // Busca via CPF se disponível
      if (cpf) {
        const response = await HTTP_CLIENT.get(
          `https://api.tse.jus.br/candidatos/${cpf}`
        );

        if (response.data) {
          const candidate = response.data;

          const fields = [
            { field: "nascimento_data", value: candidate.data_nascimento },
            { field: "naturalidade", value: candidate.natural },
            { field: "ocupacao", value: candidate.descricao_ocupacao },
            { field: "estado_civil", value: candidate.estado_civil },
            { field: "grau_instrucao", value: candidate.grau_instrucao },
          ];

          for (const { field, value } of fields) {
            if (value) {
              attempts.push({
                field,
                query: cpf,
                source: "tse_api",
                sourceUrl: `https://api.tse.jus.br/candidatos/${cpf}`,
                method: "api",
                found: true,
                value: String(value),
                confidence: 0.98,
                timestamp: new Date().toISOString(),
              });
            }
          }
        }
      }
    } catch (error) {
      // TSE API pode não estar disponível para todos
      attempts.push({
        field: fullName ? "biographical" : cpf || "",
        query: fullName || cpf || "",
        source: "tse_api",
        sourceUrl: "https://api.tse.jus.br/candidatos/",
        method: "api",
        found: false,
        value: null,
        error: "TSE API not available or not found",
        confidence: 0,
        timestamp: new Date().toISOString(),
      });
    }

    return attempts;
  },

  /**
   * Receita Federal - CNPJ
   * Informações de empresas relacionadas
   */
  async searchCNPJ(
    organizationName: string | null
  ): Promise<SourceAttempt[]> {
    const attempts: SourceAttempt[] = [];

    if (!organizationName) return attempts;

    try {
      // Busca via API da Receita Federal
      const response = await HTTP_CLIENT.get(
        "https://www.sintegra.gov.br/Modulos/Pesquisa/insc_estadual.php",
        {
          params: {
            UF: "SP",
            IE: organizationName,
          },
        }
      );

      attempts.push({
        field: "empresa_cnpj",
        query: organizationName,
        source: "receita_federal",
        sourceUrl: "https://www.sintegra.gov.br/",
        method: "html",
        found: !!response.data,
        value: response.data || null,
        confidence: 0.7,
        timestamp: new Date().toISOString(),
      });
    } catch (error) {
      attempts.push({
        field: "empresa_cnpj",
        query: organizationName,
        source: "receita_federal",
        sourceUrl: "https://www.sintegra.gov.br/",
        method: "html",
        found: false,
        value: null,
        error: error instanceof Error ? error.message : "Unknown error",
        confidence: 0,
        timestamp: new Date().toISOString(),
      });
    }

    return attempts;
  },
};

// ============================================================================
// FONTES ESTRUTURADAS - DADOS ABERTOS
// ============================================================================

export const StructuredDataSources = {
  /**
   * Wikidata - Base de conhecimento estruturada
   */
  async searchWikidata(politicianName: string): Promise<SourceAttempt[]> {
    const attempts: SourceAttempt[] = [];

    try {
      // SPARQL query para políticos brasileiros
      const sparqlQuery = `
        SELECT ?item ?itemLabel ?birthDate ?birthPlace ?occupationLabel ?imageLabel
        WHERE {
          ?item wdt:P131 wd:Q155 .
          ?item wdt:P27 wd:Q155 .
          ?item rdf:type wdno:P39 .
          ?item wdt:P17 wd:Q155 .
          ?item rdfs:label "${escapeSparqlStringLiteral(politicianName)}"@pt .
          OPTIONAL { ?item wdt:P569 ?birthDate }
          OPTIONAL { ?item wdt:P19 ?birthPlace }
          OPTIONAL { ?item wdt:P106 ?occupation }
          SERVICE wikibase:label { bd:serviceParam wikibase:language "pt,en" }
        }
        LIMIT 5
      `;

      const response = await HTTP_CLIENT.get(
        "https://query.wikidata.org/sparql",
        {
          params: {
            query: sparqlQuery,
            format: "json",
          },
        }
      );

      if (response.data?.results?.bindings?.length > 0) {
        const result = response.data.results.bindings[0];

        if (result.birthDate?.value) {
          attempts.push({
            field: "nascimento_data",
            query: politicianName,
            source: "wikidata",
            sourceUrl: `https://www.wikidata.org/wiki/${
              result.item?.value?.split("/").pop() || ""
            }`,
            method: "api",
            found: true,
            value: result.birthDate.value,
            confidence: 0.85,
            timestamp: new Date().toISOString(),
          });
        }

        if (result.birthPlace?.value) {
          attempts.push({
            field: "naturalidade",
            query: politicianName,
            source: "wikidata",
            sourceUrl: `https://www.wikidata.org/wiki/${
              result.item?.value?.split("/").pop() || ""
            }`,
            method: "api",
            found: true,
            value: result.birthPlace.value,
            confidence: 0.8,
            timestamp: new Date().toISOString(),
          });
        }
      }
    } catch (error) {
      attempts.push({
        field: "biographical",
        query: politicianName,
        source: "wikidata",
        sourceUrl: "https://query.wikidata.org/sparql",
        method: "api",
        found: false,
        value: null,
        error: error instanceof Error ? error.message : "Unknown error",
        confidence: 0,
        timestamp: new Date().toISOString(),
      });
    }

    return attempts;
  },

  /**
   * Wikipedia - Enciclopédia colaborativa
   */
  async searchWikipedia(politicianName: string): Promise<SourceAttempt[]> {
    const attempts: SourceAttempt[] = [];

    try {
      const response = await HTTP_CLIENT.get(
        "https://pt.wikipedia.org/w/api.php",
        {
          params: {
            action: "query",
            list: "search",
            srsearch: politicianName,
            format: "json",
          },
        }
      );

      if (response.data?.query?.search?.length > 0) {
        const pageTitle = response.data.query.search[0].title;

        // Busca conteúdo da página
        const pageResponse = await HTTP_CLIENT.get(
          "https://pt.wikipedia.org/w/api.php",
          {
            params: {
              action: "query",
              titles: pageTitle,
              prop: "extracts|info",
              format: "json",
            },
          }
        );

        const pageId = Object.keys(
          pageResponse.data?.query?.pages || {}
        )[0];
        const pageData = pageResponse.data?.query?.pages?.[pageId];

        if (pageData?.extract) {
          // Extrai data de nascimento
          const birthMatch = pageData.extract.match(
            /nascid[oa].*?(\d{1,2}\s+de\s+\w+\s+de\s+\d{4})/i
          );
          if (birthMatch) {
            attempts.push({
              field: "nascimento_data",
              query: politicianName,
              source: "wikipedia",
              sourceUrl: `https://pt.wikipedia.org/wiki/${pageTitle.replace(
                / /g,
                "_"
              )}`,
              method: "html",
              found: true,
              value: birthMatch[1],
              confidence: 0.7,
              timestamp: new Date().toISOString(),
            });
          }

          // Extrai naturalidade
          const birthPlaceMatch = pageData.extract.match(
            /natural[^,]*,?\s+([^,.]+)/i
          );
          if (birthPlaceMatch) {
            attempts.push({
              field: "naturalidade",
              query: politicianName,
              source: "wikipedia",
              sourceUrl: `https://pt.wikipedia.org/wiki/${pageTitle.replace(
                / /g,
                "_"
              )}`,
              method: "html",
              found: true,
              value: birthPlaceMatch[1].trim(),
              confidence: 0.65,
              timestamp: new Date().toISOString(),
            });
          }
        }
      }
    } catch (error) {
      attempts.push({
        field: "biographical",
        query: politicianName,
        source: "wikipedia",
        sourceUrl: "https://pt.wikipedia.org/",
        method: "html",
        found: false,
        value: null,
        error: error instanceof Error ? error.message : "Unknown error",
        confidence: 0,
        timestamp: new Date().toISOString(),
      });
    }

    return attempts;
  },
};

// ============================================================================
// BUSCA WEB PÚBLICA
// ============================================================================

export const WebSearchSources = {
  /**
   * Busca por variações de nome com DuckDuckGo
   */
  async searchDuckDuckGo(
    politicianName: string,
    specificField: string | null = null
  ): Promise<SourceAttempt[]> {
    const attempts: SourceAttempt[] = [];

    try {
      // DuckDuckGo não fornece API pública tradicional
      // Usamos pattern baseado em URL para hints
      const query = specificField
        ? `${politicianName} ${specificField}`
        : politicianName;
      const searchUrl = `https://duckduckgo.com/search?q=${encodeURIComponent(
        query
      )}`;

      attempts.push({
        field: specificField || "multiplo",
        query,
        source: "duckduckgo_web",
        sourceUrl: searchUrl,
        method: "html",
        found: true,
        value: null,
        confidence: 0.3,
        timestamp: new Date().toISOString(),
      });
    } catch (error) {
      attempts.push({
        field: specificField || "multiplo",
        query: politicianName,
        source: "duckduckgo_web",
        sourceUrl: null,
        method: "html",
        found: false,
        value: null,
        error: error instanceof Error ? error.message : "Unknown error",
        confidence: 0,
        timestamp: new Date().toISOString(),
      });
    }

    return attempts;
  },

  /**
   * Busca em domínios específicos (redes sociais)
   */
  async searchSocialMediaDomains(
    politicianName: string,
    fullName?: string | null,
    officeTitle?: string | null
  ): Promise<SourceAttempt[]> {
    const attempts: SourceAttempt[] = [];

    const nameParts = [officeTitle, fullName || politicianName]
      .map((part) => (part || "").trim())
      .filter(Boolean);
    if (politicianName.trim() && !nameParts.some((part) => part.toLowerCase().includes(politicianName.trim().toLowerCase()))) {
      nameParts.push(politicianName.trim());
    }
    const queryBase = [...new Set(nameParts)].join(" ");

    const socialDomains = [
      { field: "facebook_url", domain: "facebook.com" },
      { field: "instagram_url", domain: "instagram.com" },
      { field: "twitter_url", domain: "twitter.com" },
      { field: "youtube_url", domain: "youtube.com" },
      { field: "linkedin_url", domain: "linkedin.com" },
      { field: "site_oficial", domain: ".gov.br" },
    ];

    for (const { field, domain } of socialDomains) {
      try {
        const query = `site:${domain} "${queryBase}"`;
        const searchUrl = `https://www.google.com/search?q=${encodeURIComponent(
          query
        )}`;

        attempts.push({
          field,
          query,
          source: `web_search_${domain}`,
          sourceUrl: searchUrl,
          method: "html",
          found: true,
          value: null,
          confidence: 0.2,
          timestamp: new Date().toISOString(),
        });
      } catch (error) {
        attempts.push({
          field,
          query: queryBase || politicianName,
          source: `web_search_${domain}`,
          sourceUrl: null,
          method: "html",
          found: false,
          value: null,
          error: error instanceof Error ? error.message : "Unknown error",
          confidence: 0,
          timestamp: new Date().toISOString(),
        });
      }
    }

    return attempts;
  },
};

// ============================================================================
// CACHE E GERENCIAMENTO
// ============================================================================

let sourceCache: Map<string, SourceAttempt[]> = new Map();

export const SourceCache = {
  get(key: string): SourceAttempt[] | null {
    return sourceCache.get(key) || null;
  },

  set(key: string, attempts: SourceAttempt[]): void {
    sourceCache.set(key, attempts);
  },

  clear(): void {
    sourceCache.clear();
  },

  size(): number {
    return sourceCache.size;
  },
};
