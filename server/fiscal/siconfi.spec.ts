import { describe, expect, it, vi } from "vitest";
import { buildRreoUrl, fetchRreo, findRreoValue, SICONFI_BASE } from "./siconfi";

describe("buildRreoUrl", () => {
  it("builds the documented RREO query for a state", () => {
    const url = buildRreoUrl({ year: 2024, period: 6, ibgeCode: 17, sphere: "E" });
    expect(url.startsWith(`${SICONFI_BASE}/rreo?`)).toBe(true);
    const params = new URL(url).searchParams;
    expect(params.get("an_exercicio")).toBe("2024");
    expect(params.get("nr_periodo")).toBe("6");
    expect(params.get("id_ente")).toBe("17");
    expect(params.get("co_esfera")).toBe("E");
    expect(params.get("no_anexo")).toBe("RREO-Anexo 01");
  });

  it("rejects periods outside the six bimesters", () => {
    expect(() => buildRreoUrl({ year: 2024, period: 7, ibgeCode: 17, sphere: "E" })).toThrow(RangeError);
  });
});

describe("fetchRreo", () => {
  it("returns items from the API and reports HTTP errors", async () => {
    const ok = vi.fn(async () => new Response(JSON.stringify({ items: [{ cod_conta: "ReceitasExcetoIntraOrcamentarias", coluna: "PREVISÃO INICIAL", valor: 100, exercicio: 2024, periodo: 6, cod_ibge: 17, uf: "TO", anexo: "RREO-Anexo 01", conta: "x" }] })));
    const rows = await fetchRreo({ year: 2024, period: 6, ibgeCode: 17, sphere: "E" }, ok as unknown as typeof fetch);
    expect(findRreoValue(rows, "ReceitasExcetoIntraOrcamentarias", "PREVISÃO INICIAL")).toBe(100);
    const fail = vi.fn(async () => new Response("", { status: 503 }));
    await expect(fetchRreo({ year: 2024, period: 6, ibgeCode: 17, sphere: "E" }, fail as unknown as typeof fetch)).rejects.toThrow("HTTP 503");
  });

  it("returns null when the account is not in the report", () => {
    expect(findRreoValue([], "X", "Y")).toBeNull();
  });
});
