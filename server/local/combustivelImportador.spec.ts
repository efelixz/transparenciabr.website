// @vitest-environment node
import { describe, expect, it, vi } from "vitest";
import { importarArquivoAnp, importarUltimasQuatroSemanasAnp, resolveConfigAgendamentoAnp } from "./combustivelImportador";
import type { RepositorioCombustivel } from "./combustivelRepositorio";

// Fixture sintética no formato da ANP; preços/postos de teste, não coleta real.
const CABECALHO =
  "Regiao - Sigla;Estado - Sigla;Municipio;Revenda;CNPJ da Revenda;Nome da Rua;Numero Rua;Complemento;Bairro;Cep;Produto;Data da Coleta;Valor de Venda;Valor de Compra;Unidade de Medida;Bandeira";
const CSV = [
  CABECALHO,
  "SE;SP;SAO PAULO;POSTO TESTE;00.000.000/0001-00;RUA TESTE;1;;CENTRO;01000-000;GASOLINA;24/11/2026;6,00;;R$ / litro;BRANCA",
  "SE;SP;SAO PAULO;POSTO TESTE;00.000.000/0001-00;RUA TESTE;1;;CENTRO;01000-000;GASOLINA;25/11/2026;6,40;;R$ / litro;BRANCA",
  "SE;SP;CIDADE SEM IBGE;POSTO TESTE;00.000.000/0001-00;RUA TESTE;1;;CENTRO;01000-000;GASOLINA;25/11/2026;6,10;;R$ / litro;BRANCA",
  "SE;SP;SAO PAULO;POSTO TESTE;00.000.000/0001-00;RUA TESTE;1;;CENTRO;01000-000;GASOLINA;25/11/2026;;;R$ / litro;BRANCA",
].join("\r\n");

function repoFake(): RepositorioCombustivel & { gravados: unknown[]; auditorias: unknown[] } {
  const gravados: unknown[] = [];
  const auditorias: unknown[] = [];
  return {
    gravados,
    auditorias,
    garantirSchema: vi.fn(async () => {}),
    listarAliases: vi.fn(async () => []),
    gravarAgregados: vi.fn(async (casados) => {
      gravados.push(...casados);
      return casados.length;
    }),
    registrarImportacao: vi.fn(async (registro) => {
      auditorias.push(registro);
    }),
    consultarCidade: vi.fn(async () => {
      throw new Error("não usado neste teste");
    }),
  };
}

const fetchCsv = (async () => new Response(CSV, { status: 200 })) as typeof fetch;
const buscarMunicipios = async () => [{ id: 3550308, nome: "São Paulo" }];

describe("importarArquivoAnp", () => {
  it("baixa, parseia, agrega, casa com IBGE, grava upsert e audita não casados/descartadas", async () => {
    const repositorio = repoFake();
    const relatorio = await importarArquivoAnp("https://exemplo.test/anp.csv", {
      repositorio,
      fetchFn: fetchCsv,
      buscarMunicipios,
    });
    expect(relatorio.status).toBe("parcial"); // 1 descartada + 1 não casado
    expect(relatorio.linhasLidas).toBe(4);
    expect(relatorio.linhasDescartadas).toBe(1);
    expect(relatorio.agregados).toBe(2);
    expect(relatorio.agregadosCasados).toBe(1);
    expect(relatorio.gravados).toBe(1);
    expect(relatorio.sha256).toMatch(/^[0-9a-f]{64}$/);
    expect(relatorio.naoCasados).toEqual([
      { uf: "SP", municipioNomeAnp: "CIDADE SEM IBGE", motivo: "sem-correspondencia", agregados: 1 },
    ]);
    expect(repositorio.gravados[0]).toMatchObject({
      municipioIbgeId: 3550308,
      coletas: 2,
      precoMedio: 6.2,
      semanaInicio: "2026-11-23",
    });
    expect(repositorio.auditorias).toHaveLength(1);
  });

  it("erro de download vira relatório 'erro' auditado, sem lançar", async () => {
    const repositorio = repoFake();
    const relatorio = await importarArquivoAnp("https://exemplo.test/anp.csv", {
      repositorio,
      fetchFn: (async () => new Response("forbidden", { status: 403 })) as typeof fetch,
      buscarMunicipios,
    });
    expect(relatorio.status).toBe("erro");
    expect(relatorio.erro).toMatch(/HTTP 403/);
    expect(relatorio.gravados).toBe(0);
    expect(repositorio.auditorias).toHaveLength(1);
  });

  it("rodada completa não derruba os outros arquivos quando um falha", async () => {
    const repositorio = repoFake();
    let chamada = 0;
    const fetchFn = (async () => {
      chamada += 1;
      return chamada === 2 ? new Response("erro", { status: 500 }) : new Response(CSV, { status: 200 });
    }) as typeof fetch;
    const rodada = await importarUltimasQuatroSemanasAnp({
      repositorio,
      fetchFn,
      buscarMunicipios,
      arquivos: ["https://exemplo.test/a.csv", "https://exemplo.test/b.csv", "https://exemplo.test/c.csv"],
    });
    expect(rodada.status).toBe("parcial");
    expect(rodada.arquivos.map((item) => item.status)).toEqual(["parcial", "erro", "parcial"]);
  });
});

describe("resolveConfigAgendamentoAnp", () => {
  it("padrão semanal ligado; cron inválido cai no padrão; desligar é explícito", () => {
    expect(resolveConfigAgendamentoAnp({})).toMatchObject({ enabled: true, timezone: "America/Sao_Paulo" });
    expect(resolveConfigAgendamentoAnp({ ANP_IMPORT_CRON: "não é cron" }).cronExpression).toBe("30 6 * * 2");
    expect(resolveConfigAgendamentoAnp({ ANP_IMPORT_ENABLED: "false" }).enabled).toBe(false);
  });
});
