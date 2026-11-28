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
  query.mockImplementation(async(sql:string)=>sql.includes("count(*)")?{rows:[{total:1}]}:sql.includes("min(publication_date)")?{rows:[{start:"2026-11-19",end:"2026-11-19",collected:"2026-11-19T12:00:00Z"}]}:{rows:[{id:"contract"}]});
  const response=await fetch(`${base}/api/contratos?search=${encodeURIComponent("'; DROP TABLE users; --")}`);
  expect(response.status).toBe(200);const value=await response.json();
  expect(value.items).toHaveLength(1);expect(value.coverage.start).toBe("2026-11-19");
  const call=query.mock.calls.find(([sql])=>sql.includes("LIMIT"))!;
  expect(call[0]).not.toContain("DROP TABLE");expect(call[1][0]).toContain("DROP TABLE");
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
