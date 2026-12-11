// @vitest-environment node
import { createServer, type Server } from "node:http";
import type { AddressInfo } from "node:net";
import AdmZip from "adm-zip";
import { afterEach, expect, it } from "vitest";
import { openRemoteZip } from "./remoteZip";

let server: Server;
afterEach(async () => {
  server?.closeAllConnections();
  if (server) await new Promise<void>((resolve) => server.close(() => resolve()));
});
async function archiveServer(mode: "ranges" | "no-ranges" | "changed") {
  const zip = new AdmZip();
  zip.addFile("receitas.csv", Buffer.from("receipt data"));
  zip.addFile("unrelated.csv", Buffer.alloc(100000, 1));
  const buffer = zip.toBuffer();
  const requests: string[] = [];
  server = createServer((req, res) => {
    res.setHeader("ETag", '"snapshot-1"');
    if (req.method === "HEAD") { res.setHeader("Content-Length", buffer.length); res.end(); return; }
    const range = req.headers.range || "";
    requests.push(range);
    if (mode === "changed" && requests.length > 1) { res.writeHead(412); res.end(); return; }
    if (mode === "no-ranges") { res.writeHead(200); res.end(buffer); return; }
    expect(req.headers["if-match"]).toBe('"snapshot-1"');
    const match = /^bytes=(\d+)-(\d+)$/.exec(range)!;
    const start = Number(match[1]); const end = Number(match[2]);
    res.writeHead(206, { "Content-Range": `bytes ${start}-${end}/${buffer.length}`, "Content-Length": end - start + 1 });
    res.end(buffer.subarray(start, end + 1));
  });
  await new Promise<void>((resolve) => server.listen(0, "127.0.0.1", resolve));
  return { url: `http://127.0.0.1:${(server.address() as AddressInfo).port}/archive.zip`, requests };
}
it("reads only selected ZIP entries through validated ranges", async () => {
  const { url, requests } = await archiveServer("ranges");
  const zip = await openRemoteZip(url);
  const chunks: Buffer[] = [];
  for await (const chunk of zip.files.find((file) => file.path === "receitas.csv")!.stream()) chunks.push(chunk);
  expect(Buffer.concat(chunks).toString()).toBe("receipt data");
  expect(requests.every((range) => range.startsWith("bytes="))).toBe(true);
});
it("rejects servers ignoring byte ranges", async () => {
  const { url } = await archiveServer("no-ranges");
  await expect(openRemoteZip(url)).rejects.toThrow("intervalo solicitado");
});
it("fails when the source changes while the ZIP directory is being read", async () => {
  const { url } = await archiveServer("changed");
  await expect(openRemoteZip(url)).rejects.toThrow("412");
});
