// @vitest-environment node
import { beforeEach, expect, it, vi } from "vitest";

const query = vi.hoisted(() => vi.fn());
vi.mock("./client", () => ({ getPgPool: () => ({ query }) }));
vi.mock("../cache/redis", () => ({
  getCacheNamespaceVersion: async () => "test",
  getJsonCache: async () => null,
  setJsonCache: async () => {},
}));

import { getPoliticianEntityResolution, listPoliticians } from "./politiciansReadAdapter";

beforeEach(() => query.mockReset());

// Regressão auditoria 2026-12-12: resolver?query=Lula devolvia Lula da
// Fonte com confidence 0.9 e metodo "exata".
it("resolver 'Lula' sem o presidente na base devolve parcial, nunca exata", async () => {
  query.mockResolvedValue({
    rows: [
      {
        slug: "dep-1-lula-da-fonte",
        display_name: "Lula da Fonte",
        full_name: "Luiz Eduardo da Fonte",
        office_title: "Deputado Federal",
        source_url: "https://dadosabertos.camara.leg.br/api/v2/deputados/1",
        aliases: [],
      },
    ],
  });
  const result = await getPoliticianEntityResolution("Lula");
  expect(result.metodo).toBe("parcial");
  expect(result.confidence).toBeLessThanOrEqual(0.6);
  expect(result.aviso).toMatch(/parcial/i);
  // Candidatos buscados sem acento/caixa e por apelido verificado.
  const [sql, params] = query.mock.calls[0];
  expect(sql).toContain("politician_aliases");
  expect(params).toContain("lula");
});

it("resolver 'Lula' com presidente e apelido gravado resolve para o presidente", async () => {
  query.mockResolvedValue({
    rows: [
      {
        slug: "dep-1-lula-da-fonte",
        display_name: "Lula da Fonte",
        full_name: "Luiz Eduardo da Fonte",
        office_title: "Deputado Federal",
        source_url: null,
        aliases: [],
      },
      {
        slug: "exec-presidente-luiz-inacio-lula-da-silva",
        display_name: "Luiz Inácio Lula da Silva",
        full_name: "Luiz Inácio Lula da Silva",
        office_title: "Presidente da República",
        source_url: "https://www.gov.br/planalto/pt-br/conheca-a-presidencia/biografia-do-presidente",
        aliases: ["lula"],
      },
    ],
  });
  const result = await getPoliticianEntityResolution("Lula");
  expect(result.slug).toBe("exec-presidente-luiz-inacio-lula-da-silva");
  expect(result.metodo).toBe("alias");
  expect(result.confidence).toBeGreaterThan(0.9);
});

it("busca da lista normaliza acento dos dois lados", async () => {
  query.mockImplementation(async (sql: string) =>
    typeof sql === "string" && sql.includes("COUNT(*)") ? { rows: [{ total: "0" }] } : { rows: [] },
  );
  await listPoliticians({ search: "Rogério Marinho" });
  const [sql, params] = query.mock.calls.find(
    ([candidate]) => typeof candidate === "string" && candidate.includes("COUNT(*)"),
  ) as [string, string[]];
  expect(sql).toContain("translate(lower(");
  expect(params[0]).toBe("%rogeriomarinho%");
});
