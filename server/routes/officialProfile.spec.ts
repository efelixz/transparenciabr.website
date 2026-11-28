// @vitest-environment node
import { createServer } from "node:http";
import type { AddressInfo } from "node:net";
import express from "express";
import { beforeAll,afterAll,expect,it,vi } from "vitest";
import { getOfficialProfileSnapshot } from "./officialProfile";
const query=vi.hoisted(()=>vi.fn());
vi.mock("../postgres/client",()=>({getPgPool:()=>({query})}));
let server:ReturnType<typeof createServer>;let base:string;
beforeAll(async()=>{const app=express();app.get('/api/politicos/:slug/evidencias',getOfficialProfileSnapshot);server=app.listen(0,'127.0.0.1');await new Promise<void>(resolve=>server.once('listening',resolve));base=`http://127.0.0.1:${(server.address() as AddressInfo).port}`;});
afterAll(async()=>{server.closeAllConnections();await new Promise<void>(resolve=>server.close(()=>resolve()));});
it('distinguishes a missing import from an imported snapshot with zero matching records',async()=>{
 query.mockResolvedValueOnce({rows:[]});let response=await fetch(`${base}/api/politicos/test/evidencias?year=2026`);expect((await response.json()).available).toBe(false);
 query.mockResolvedValueOnce({rows:[{id:1,total:0,metadata:{count:0,totalCents:0},sources:[]}]}).mockResolvedValueOnce({rows:[]});response=await fetch(`${base}/api/politicos/test/evidencias?year=2026`);const data=await response.json();expect(data.available).toBe(true);expect(data.metadata.totalCents).toBe(0);
});
it('validates pagination before touching the database',async()=>{query.mockClear();for(const params of ['page=-1','pageSize=999','kind=sql','year=NaN'])expect((await fetch(`${base}/api/politicos/test/evidencias?${params}`)).status).toBe(400);expect(query).not.toHaveBeenCalled();});
