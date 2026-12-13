// @vitest-environment node
/**
 * O servidor de arquivo é local (http://127.0.0.1), mas o caminho real
 * exige https público (SSRF): os testes de leitura usam a costura
 * explícita fetchImpl/lookupImpl — a URL continua https de host
 * público, a validação roda inteira e só o transporte é desviado para
 * o servidor local. Sem opções (produção), http/privado é recusado
 * antes de qualquer fetch, como provam os últimos testes.
 */
import { createServer, type Server } from "node:http";
import type { AddressInfo } from "node:net";
import AdmZip from "adm-zip";
import { afterEach, expect, it, vi } from "vitest";
import { openRemoteZip, type RemoteZipOptions } from "./remoteZip";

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
  const localOrigin = `http://127.0.0.1:${(server.address() as AddressInfo).port}`;
  const options: RemoteZipOptions = {
    // Host fictício resolvendo para IP público: passa na validação real.
    lookupImpl: async () => [{ address: "93.184.216.34", family: 4 }],
    // Só o transporte é desviado para o servidor de teste local.
    fetchImpl: (input, init) => {
      const target = new URL(String(input));
      return fetch(`${localOrigin}${target.pathname}${target.search}`, init);
    },
  };
  return { url: "https://zip.oficial.test/archive.zip", requests, options };
}
it("reads only selected ZIP entries through validated ranges", async () => {
  const { url, requests, options } = await archiveServer("ranges");
  const zip = await openRemoteZip(url, options);
  const chunks: Buffer[] = [];
  for await (const chunk of zip.files.find((file) => file.path === "receitas.csv")!.stream()) chunks.push(chunk);
  expect(Buffer.concat(chunks).toString()).toBe("receipt data");
  expect(requests.every((range) => range.startsWith("bytes="))).toBe(true);
});
it("rejects servers ignoring byte ranges", async () => {
  const { url, options } = await archiveServer("no-ranges");
  await expect(openRemoteZip(url, options)).rejects.toThrow("intervalo solicitado");
});
it("fails when the source changes while the ZIP directory is being read", async () => {
  const { url, options } = await archiveServer("changed");
  await expect(openRemoteZip(url, options)).rejects.toThrow("412");
});
it("refuses http, private IP and localhost on the real path, before any fetch", async () => {
  const fetchImpl = vi.fn(async () => { throw new Error("fetch não deveria ser chamado"); });
  await expect(openRemoteZip("http://127.0.0.1:8080/archive.zip", { fetchImpl })).rejects.toThrow("https");
  await expect(openRemoteZip("https://127.0.0.1/archive.zip", { fetchImpl })).rejects.toThrow("privado");
  await expect(openRemoteZip("https://localhost/archive.zip", { fetchImpl })).rejects.toThrow("local/interno");
  expect(fetchImpl).not.toHaveBeenCalled();
});
it("refuses a public hostname resolving to a private address, before any fetch", async () => {
  const fetchImpl = vi.fn(async () => { throw new Error("fetch não deveria ser chamado"); });
  await expect(openRemoteZip("https://zip.oficial.test/archive.zip", {
    fetchImpl,
    lookupImpl: async () => [{ address: "10.0.0.1", family: 4 }],
  })).rejects.toThrow("privado");
  expect(fetchImpl).not.toHaveBeenCalled();
});
it("revalidates redirects and refuses a hop to a private address", async () => {
  const fetchImpl = vi.fn(async () =>
    new Response(null, { status: 302, headers: { location: "https://169.254.169.254/latest/meta-data/" } }));
  await expect(openRemoteZip("https://zip.oficial.test/archive.zip", {
    fetchImpl: fetchImpl as typeof fetch,
    lookupImpl: async () => [{ address: "93.184.216.34", family: 4 }],
  })).rejects.toThrow("privado");
  expect(fetchImpl).toHaveBeenCalledTimes(1);
});
