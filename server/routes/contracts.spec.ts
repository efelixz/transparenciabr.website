// @vitest-environment node
import { createServer } from "node:http";
import type { AddressInfo } from "node:net";
import express from "express";
import { afterAll,beforeAll,expect,it,vi } from "vitest";
import { getPublicContracts } from "./contracts";

const query=vi.hoisted(()=>vi.fn());
vi.mock("../postgres/client",()=>({getPgPool:()=>({query})}));
let server:ReturnType<typeof createServer>;let base:string;
beforeAll(async()=>{const app=express();app.get("/api/contratos",getPublicContracts);server=app.listen(0,"127.0.0.1");await new Promise<void>((resolve)=>server.once("listening",resolve));base=`http://127.0.0.1:${(server.address() as AddressInfo).port}`;});
afterAll(async()=>{server.closeAllConnections();await new Promise<void>((resolve)=>server.close(()=>resolve()));});
it("rejects malformed pagination and tax IDs without touching the database",async()=>{
  query.mockClear();
  for(const params of ["page=-1","page=NaN","pageSize=10000","cnpj=00000000000000","page=1&page=2"]){expect((await fetch(`${base}/api/contratos?${params}`)).status).toBe(400);}
  expect(query).not.toHaveBeenCalled();
});
it("keeps search input in query parameters and returns source coverage",async()=>{
  query.mockImplementation(async(sql:string)=>sql.includes("count(*)::int AS total FROM public_contracts WHERE")?{rows:[{total:1}]}:sql.includes("min(publication_date)")&&!sql.includes("WHERE")?{rows:[{start:"2026-11-19",end:"2026-11-19",collected:"2026-11-19T12:00:00Z",total:1}]}:{rows:[{id:"contract"}]});
  const response=await fetch(`${base}/api/contratos?search=${encodeURIComponent("'; DROP TABLE users; --")}`);
  expect(response.status).toBe(200);const value=await response.json();
  expect(value.items).toHaveLength(1);expect(value.coverage.start).toBe("2026-11-19");
  const call=query.mock.calls.find(([sql])=>sql.includes("LIMIT"))!;
  expect(call[0]).not.toContain("DROP TABLE");expect(call[1][0]).toContain("DROP TABLE");
});

it("rejects inverted ranges and unknown sort without touching the database", async () => {
  query.mockClear();
  for (const params of ["dateFrom=2026-02-01&dateTo=2026-01-01", "minValue=100&maxValue=10", "sort=valor;DROP", "dateFrom=01/01/2026", "minValue=-5"]) {
    expect((await fetch(`${base}/api/contratos?${params}`)).status).toBe(400);
  }
  expect(query).not.toHaveBeenCalled();
});

it("applies period, value range and whitelisted sort as parameters and returns filtered summary/history", async () => {
  query.mockClear();
  query.mockImplementation(async (sql: string) =>
    sql.includes("count(*)::int AS total FROM public_contracts WHERE") ? { rows: [{ total: 3 }] }
    : sql.includes("GROUP BY 1") ? { rows: [{ year: 2025, contracts: 1, withValue: 1, totalValue: "100.00" }, { year: 2026, contracts: 2, withValue: 1, totalValue: "250.00" }] }
    : sql.includes('"withValue"') ? { rows: [{ start: "2025-01-10", end: "2026-02-01", withValue: 2, totalValue: "350.00" }] }
    : sql.includes("min(publication_date)") ? { rows: [{ start: "2025-01-01", end: "2026-03-01", collected: "2026-03-02T00:00:00Z", total: 32067 }] }
    : { rows: [{ id: "contract" }] });
  const response = await fetch(`${base}/api/contratos?state=SP&city=${encodeURIComponent("São Paulo")}&dateFrom=2025-01-01&dateTo=2026-12-31&minValue=1000&maxValue=5000000&sort=valor-desc`);
  expect(response.status).toBe(200);
  const value = await response.json();
  expect(value.summary).toEqual({ start: "2025-01-10", end: "2026-02-01", withValue: 2, withoutValue: 1, totalValue: "350.00" });
  expect(value.history).toHaveLength(2);
  expect(value.coverage.total).toBe(32067);
  const call = query.mock.calls.find(([sql]) => sql.includes("LIMIT"))!;
  expect(call[0]).toContain("publication_date >= $3");
  expect(call[0]).toContain("global_value <= $6");
  expect(call[0]).toContain("ORDER BY global_value DESC NULLS LAST");
  expect(call[1].slice(0, 6)).toEqual(["SP", "São Paulo", "2025-01-01", "2026-12-31", 1000, 5000000]);
});

it("restricts contracts to the selected state and municipality using parameters", async () => {
  query.mockClear();
  const response = await fetch(`${base}/api/contratos?state=SP&city=${encodeURIComponent("São Paulo")}`);
  expect(response.status).toBe(200);
  const call = query.mock.calls.find(([sql]) => sql.includes("LIMIT"))!;
  expect(call[0]).toContain("state=$1");
  expect(call[0]).toContain("lower(city)=lower($2)");
  expect(call[1].slice(0, 2)).toEqual(["SP", "São Paulo"]);
});
