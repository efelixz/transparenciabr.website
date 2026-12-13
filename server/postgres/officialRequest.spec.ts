// @vitest-environment node
import { afterEach,expect,it,vi } from "vitest";
import { officialRequest } from "./officialRequest";
afterEach(()=>vi.unstubAllGlobals());
// DNS fake público: a validação anti-SSRF roda antes do fetch stubado.
const lookupPublico=async()=>[{address:"93.184.216.34",family:4}];
it("retries transient failures but does not retry authentication errors",async()=>{
  const request=vi.fn().mockRejectedValueOnce(new Error("network")).mockResolvedValueOnce(new Response("{}",{status:200}));
  vi.stubGlobal("fetch",request);
  expect((await officialRequest("https://example.invalid",{}, {delayMs:0,lookupImpl:lookupPublico})).status).toBe(200);
  expect(request).toHaveBeenCalledTimes(2);
  request.mockReset().mockResolvedValue(new Response("denied",{status:401}));
  expect((await officialRequest("https://example.invalid",{}, {delayMs:0,lookupImpl:lookupPublico})).status).toBe(401);
  expect(request).toHaveBeenCalledTimes(1);
});
it("limits retries and reports server failure without a false success",async()=>{
  const request=vi.fn().mockImplementation(async()=>new Response("unavailable",{status:503,headers:{"Retry-After":"0"}}));
  vi.stubGlobal("fetch",request);
  await expect(officialRequest("https://example.invalid",{}, {attempts:2,delayMs:0,lookupImpl:lookupPublico})).rejects.toThrow("HTTP 503");
  expect(request).toHaveBeenCalledTimes(2);
});
