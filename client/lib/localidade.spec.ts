import { describe, expect, it, vi } from "vitest";
import {
  LOCALIDADE_PILOTO,
  custoPorHabitante,
  fetchPopulacaoMunicipal,
  ibgePopulacaoUrl,
  isUfValida,
  normalizarNomeLocal,
  parseIbgePopulacao,
  populacaoMaisRecente,
  saoComparaveis,
} from "./localidade";

// Fixture no formato real da API de Agregados do IBGE (agregado 6579,
// variável 9324), com lacuna de anos como a série publicada tem.
// Os números são de teste, não são a população oficial de lugar nenhum.
const FIXTURE_IBGE = [
  {
    id: "9324",
    variavel: "População residente estimada",
    unidade: "Pessoas",
    resultados: [
      {
        classificacoes: [],
        series: [
          {
            localidade: { id: "3550308", nivel: { id: "N6", nome: "Município" }, nome: "Município de Teste (SP)" },
            serie: { "2021": "1000000", "2024": "1100000", "2025": "..." },
          },
          {
            localidade: { id: "3509502", nivel: { id: "N6", nome: "Município" }, nome: "Outro Município (SP)" },
            serie: { "2024": "999" },
          },
        ],
      },
    ],
  },
];

describe("localidade piloto e UF", () => {
  it("piloto é São Paulo/SP com código IBGE, sem travar outras cidades", () => {
    expect(LOCALIDADE_PILOTO).toEqual({ uf: "SP", municipioNome: "São Paulo", municipioIbgeId: 3550308 });
    expect(isUfValida("SP")).toBe(true);
    expect(isUfValida("XX")).toBe(false);
    expect(isUfValida(null)).toBe(false);
  });

  it("normaliza nomes para casar fontes com grafias diferentes", () => {
    expect(normalizarNomeLocal("  SÃO   PAULO ")).toBe(normalizarNomeLocal("São Paulo"));
    expect(normalizarNomeLocal(null)).toBe("");
  });
});

describe("adaptador IBGE de população municipal", () => {
  it("monta a URL do agregado 6579/variável 9324 e rejeita código inválido", () => {
    expect(ibgePopulacaoUrl(3550308)).toContain("/agregados/6579/periodos/-15/variaveis/9324?localidades=N6[3550308]");
    expect(() => ibgePopulacaoUrl(123)).toThrow(RangeError);
  });

  it("extrai só o município pedido e descarta valor não numérico sem virar zero", () => {
    const populacao = parseIbgePopulacao(FIXTURE_IBGE, 3550308);
    expect(populacao.porAno).toEqual({ 2021: 1000000, 2024: 1100000 });
    expect(populacao.municipioNome).toBe("Município de Teste (SP)");
    expect(populacaoMaisRecente(populacao)).toEqual({ ano: 2024, habitantes: 1100000 });
  });

  it("payload inesperado vira série vazia, não dado inventado", () => {
    const populacao = parseIbgePopulacao({ erro: true }, 3550308);
    expect(populacao.porAno).toEqual({});
    expect(populacaoMaisRecente(populacao)).toBeNull();
  });

  it("fetch usa a URL oficial e propaga falha da fonte", async () => {
    const fetchFn = vi.fn(async () => ({ ok: true, json: async () => FIXTURE_IBGE })) as unknown as typeof fetch;
    const populacao = await fetchPopulacaoMunicipal(3550308, { fetchFn });
    expect(populacao.porAno[2024]).toBe(1100000);
    const falhando = vi.fn(async () => ({ ok: false, json: async () => ({}) })) as unknown as typeof fetch;
    await expect(fetchPopulacaoMunicipal(3550308, { fetchFn: falhando })).rejects.toThrow(/IBGE/);
  });
});

describe("custoPorHabitante", () => {
  const populacao = parseIbgePopulacao(FIXTURE_IBGE, 3550308);

  it("calcula só com população do mesmo ano do fato, com fórmula rastreável", () => {
    const resultado = custoPorHabitante({ valor: 11000000, ano: 2024, populacao });
    expect(resultado).toMatchObject({ status: "ok", ano: 2024, habitantes: 1100000, porHabitante: 10 });
  });

  it("ano sem população publicada é lacuna honesta, sem usar ano vizinho", () => {
    const resultado = custoPorHabitante({ valor: 11000000, ano: 2022, populacao });
    expect(resultado).toEqual({ status: "sem-populacao-do-periodo", ano: 2022, anosDisponiveis: [2021, 2024] });
  });

  it("sem valor ou sem município identificado não estima", () => {
    expect(custoPorHabitante({ valor: null, ano: 2024, populacao }).status).toBe("sem-valor");
    expect(custoPorHabitante({ valor: 100, ano: null, populacao }).status).toBe("sem-valor");
    expect(custoPorHabitante({ valor: 100, ano: 2024, populacao: null }).status).toBe("sem-municipio-identificado");
  });
});

describe("saoComparaveis", () => {
  const base = { indicador: "preco-gasolina", unidade: "R$/litro", periodo: "2025-11", fonte: "ANP", valor: 6 };
  it("exige mesmo indicador, unidade, período e fonte", () => {
    expect(saoComparaveis(base, { ...base, valor: 6.5 })).toBe(true);
    expect(saoComparaveis(base, { ...base, periodo: "2025-10" })).toBe(false);
    expect(saoComparaveis(base, { ...base, unidade: "R$/m3" })).toBe(false);
    expect(saoComparaveis(base, { ...base, fonte: "outra" })).toBe(false);
  });
});
