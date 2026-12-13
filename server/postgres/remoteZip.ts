import { PassThrough, Readable } from "node:stream";
import { Open } from "unzipper";
import { assertPublicHttpsUrl, type LookupImpl } from "../security/safeUrl";

const REDIRECT_STATUSES = new Set([301, 302, 303, 307, 308]);

/**
 * Fetch com redirect manual revalidado como https público a cada salto:
 * ZIP oficial pode redirecionar para CDN, mas nunca para IP privado.
 * Devolve também a URL final para os Range seguintes irem direto nela.
 */
/**
 * Costura de teste explícita (mesmo padrão de officialRequest): só o
 * transporte e a resolução DNS são injetáveis. A validação https
 * público (assertPublicHttpsUrl) roda sempre, em todo salto — não há
 * como desligá-la por aqui. Produção não passa opções.
 */
export interface RemoteZipOptions {
  fetchImpl?: typeof fetch;
  lookupImpl?: LookupImpl;
}

async function fetchZip(url: string, init: RequestInit, options: RemoteZipOptions): Promise<{ response: Response; finalUrl: string }> {
  const fetchImpl = options.fetchImpl ?? fetch;
  let currentUrl = url;
  for (let hop = 0; ; hop++) {
    const parsed = await assertPublicHttpsUrl(currentUrl, options.lookupImpl);
    const response = await fetchImpl(parsed.toString(), { ...init, redirect: "manual" });
    if (!REDIRECT_STATUSES.has(response.status)) return { response, finalUrl: parsed.toString() };
    const location = response.headers.get("location");
    await response.body?.cancel().catch(() => undefined);
    if (!location || hop >= 3) throw new Error("Redirecionamento inválido ou excessivo do ZIP remoto.");
    currentUrl = new URL(location, parsed).toString();
  }
}

class RangeStream extends PassThrough {
  override pipe<T extends NodeJS.WritableStream>(destination: T, options?: { end?: boolean }): T {
    // unzipper's custom-source adapter does not forward errors for every directory read.
    if (this.listenerCount("error") === 0) this.once("error", (error) => destination.emit("error", error));
    return super.pipe(destination, options);
  }
}

/** Reads the ZIP central directory and selected entries using HTTP byte ranges. */
export async function openRemoteZip(url: string, options: RemoteZipOptions = {}) {
  const { response: metadata, finalUrl } = await fetchZip(url, {
    method: "HEAD",
    signal: AbortSignal.timeout(30000),
  }, options);
  if (!metadata.ok) throw new Error(`ZIP indisponível: HTTP ${metadata.status}`);
  const size = Number(metadata.headers.get("content-length"));
  if (!Number.isSafeInteger(size) || size <= 0 || size > 8 * 1024 ** 3) throw new Error("Tamanho do ZIP inválido ou acima do limite de 8 GB");
  const etag = metadata.headers.get("etag");
  const active = new Set<PassThrough>();
  const directory = await Open.custom({
    size: async () => size,
    stream(offset: number, length?: number) {
      const output = new RangeStream();
      active.add(output);
      const controller = new AbortController();
      output.on("close", () => { active.delete(output); controller.abort(); });
      const end = length ? Math.min(size - 1, offset + length - 1) : size - 1;
      void fetchZip(finalUrl, {
        headers: { Range: `bytes=${offset}-${end}`, ...(etag && !etag.startsWith("W/") ? { "If-Match": etag } : {}) },
        signal: AbortSignal.any([controller.signal, AbortSignal.timeout(10 * 60 * 1000)]),
      }, options).then(({ response }) => {
        if (response.status !== 206 || !response.body || response.headers.get("content-range") !== `bytes ${offset}-${end}/${size}`) {
          void response.body?.cancel();
          throw new Error(`Servidor não respeitou o intervalo solicitado: HTTP ${response.status}`);
        }
        const input = Readable.fromWeb(response.body as import("node:stream/web").ReadableStream);
        input.on("error", (error) => output.destroy(error));
        output.on("close", () => input.destroy());
        input.pipe(output);
      }).catch((error) => { if (!output.destroyed) output.destroy(error); });
      return output;
    },
  });
  return {
    ...directory,
    files: directory.files.map((file) => ({
      ...file,
      stream() {
        const before = new Set(active);
        const entry = file.stream();
        const requests = [...active].filter((request) => !before.has(request));
        for (const request of requests) request.once("error", (error) => entry.destroy(error));
        entry.once("close", () => requests.forEach((request) => request.destroy()));
        return entry;
      },
    })),
  };
}
