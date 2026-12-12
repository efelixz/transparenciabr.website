// @vitest-environment node
import fs from "node:fs";
import path from "node:path";
import { describe, expect, it } from "vitest";
import { COMBUSTIVEL_SCHEMA_SQL } from "./combustivelSchema";
import { criarRepositorioCombustivelPg } from "./combustivelRepositorio";

describe("combustivelSchema", () => {
  it("SQL embutida não diverge do arquivo combustivelSchema.sql entregue", () => {
    const arquivo = fs.readFileSync(path.join(process.cwd(), "server/local/combustivelSchema.sql"), "utf8");
    expect(COMBUSTIVEL_SCHEMA_SQL.trim()).toBe(arquivo.trim());
  });

  it("define agregado com PK de upsert, auditoria e aliases, de forma idempotente", () => {
    expect(COMBUSTIVEL_SCHEMA_SQL).toContain("CREATE TABLE IF NOT EXISTS anp_combustivel_municipio_semana");
    expect(COMBUSTIVEL_SCHEMA_SQL).toContain("PRIMARY KEY (municipio_ibge_id, produto, unidade, semana_inicio)");
    expect(COMBUSTIVEL_SCHEMA_SQL).toContain("CREATE TABLE IF NOT EXISTS anp_combustivel_importacao");
    expect(COMBUSTIVEL_SCHEMA_SQL).toContain("CREATE TABLE IF NOT EXISTS anp_municipio_alias");
    expect(COMBUSTIVEL_SCHEMA_SQL).toContain("CHECK (coletas > 0)");
  });

  it("repositório grava com ON CONFLICT na PK (upsert, sem duplicar semana)", async () => {
    const chamadas: { sql: string; params?: unknown[] }[] = [];
    const pool = {
      query: async (sql: string, params?: unknown[]) => {
        chamadas.push({ sql, params });
        return { rows: [] };
      },
    };
    const repositorio = criarRepositorioCombustivelPg(pool);
    const gravados = await repositorio.gravarAgregados(
      [
        {
          uf: "SP",
          municipioNomeAnp: "SAO PAULO",
          produto: "GASOLINA",
          unidade: "R$ / litro",
          semanaInicio: "2026-11-23",
          coletas: 2,
          precoMedio: 6.2,
          precoMinimo: 6,
          precoMaximo: 6.4,
          primeiraColeta: "2026-11-24",
          ultimaColeta: "2026-11-25",
          municipioIbgeId: 3550308,
          municipioNomeIbge: "São Paulo",
          municipioNomeNormalizado: "sao paulo",
          casamento: "nome-normalizado",
        },
      ],
      "https://exemplo.test/anp.csv",
    );
    expect(gravados).toBe(1);
    expect(chamadas[0].sql).toContain("ON CONFLICT (municipio_ibge_id, produto, unidade, semana_inicio) DO UPDATE");
    expect(chamadas[0].params).toContain(3550308);
  });
});
