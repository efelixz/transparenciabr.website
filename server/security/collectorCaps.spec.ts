// @vitest-environment node
/**
 * Rodada 2: coletores de host fixo com teto durante a leitura.
 * Cada caso alimenta uma resposta acima do teto (streaming, sem
 * Content-Length honesto) e exige recusa — antes, o corpo inteiro
 * era bufferizado (economia/GDELT/RSS/SAPL/regionSearch e demais).
 */
import { describe, expect, it, vi } from "vitest";
import {
  cappedAxiosConfig,
  readArrayBufferCapped,
  readJsonCapped,
  readTextCapped,
} from "./safeUrl";
import { fetchRreo } from "../fiscal/siconfi";
import { coletarParlamentaresSapl } from "../rodada2/casasLegislativas";
import { buscarMunicipiosIbge } from "../local/combustivelCasamento";
import { baixarCsvAnp } from "../local/combustivelImportador";

function streamingResponse(totalBytes: number): Response {
  const chunk = new Uint8Array(64 * 1024).fill(120); // "x"
  let sent = 0;
  const body = new ReadableStream<Uint8Array>({
    pull(controller) {
      if (sent >= totalBytes) {
        controller.close();
        return;
      }
      sent += chunk.byteLength;
      controller.enqueue(chunk);
    },
  });
  return new Response(body, { status: 200 });
}

describe("teto durante a leitura", () => {
  it("readText/Json/ArrayBuffer cortam stream acima do teto", async () => {
    await expect(readTextCapped(streamingResponse(300_000), 100_000)).rejects.toThrow(/limite/);
    await expect(readJsonCapped(streamingResponse(300_000), 100_000)).rejects.toThrow(/limite/);
    await expect(readArrayBufferCapped(streamingResponse(300_000), 100_000)).rejects.toThrow(/limite/);
    await expect(readTextCapped(new Response("ok"), 100_000)).resolves.toBe("ok");
  });

  it("Content-Length declarado acima do teto recusa de cara", async () => {
    const response = new Response("pequeno", {
      status: 200,
      headers: { "content-length": "999999999" },
    });
    await expect(readTextCapped(response, 100_000)).rejects.toThrow(/limite/);
  });

  it("config axios de coletor tem teto, sem proxy e redirect só https público", () => {
    const config = cappedAxiosConfig(1234);
    expect(config.maxContentLength).toBe(1234);
    expect(config.maxBodyLength).toBe(1234);
    expect(config.proxy).toBe(false);
    expect(() => config.beforeRedirect({ href: "https://169.254.169.254/latest/" })).toThrow();
    expect(() => config.beforeRedirect({ href: "http://dadosabertos.camara.leg.br/api" })).toThrow();
    expect(() => config.beforeRedirect({ href: "https://dadosabertos.camara.leg.br/api" })).not.toThrow();
  });
});

describe("coletores nomeados no checklist recusam corpo gigante", () => {
  it("SICONFI (fetchRreo) corta acima de 32 MB", async () => {
    const fetchImpl = vi.fn(async () => streamingResponse(33 * 1024 * 1024));
    await expect(
      fetchRreo({ year: 2024, period: 6, ibgeCode: 17, sphere: "E" }, fetchImpl as unknown as typeof fetch),
    ).rejects.toThrow(/limite/);
  }, 30_000);

  it("SAPL genérico corta página acima de 5 MB e manda timeout", async () => {
    let seenInit: RequestInit | undefined;
    const fetchFn = (async (_url: unknown, init?: RequestInit) => {
      seenInit = init;
      return streamingResponse(6 * 1024 * 1024);
    }) as typeof fetch;
    await expect(coletarParlamentaresSapl("https://sapl.exemplo.gov.br", fetchFn))
      .rejects.toThrow(/limite/);
    expect(seenInit?.signal).toBeInstanceOf(AbortSignal);
  }, 30_000);

  it("IBGE municípios corta acima de 8 MB e manda timeout", async () => {
    let seenInit: RequestInit | undefined;
    const fetchFn = (async (_url: unknown, init?: RequestInit) => {
      seenInit = init;
      return streamingResponse(9 * 1024 * 1024);
    }) as typeof fetch;
    await expect(buscarMunicipiosIbge("SP", { fetchFn })).rejects.toThrow(/limite/);
    expect(seenInit?.signal).toBeInstanceOf(AbortSignal);
  }, 30_000);

  it("ANP CSV corta acima de 256 MB e recusa URL não-https pública", async () => {
    const fetchFn = (async () => streamingResponse(257 * 1024 * 1024)) as typeof fetch;
    await expect(baixarCsvAnp("https://www.gov.br/anp/arquivo.csv", { fetchFn }))
      .rejects.toThrow(/limite/);
    await expect(baixarCsvAnp("http://127.0.0.1/arquivo.csv", { fetchFn }))
      .rejects.toThrow(/https|privado|local/);
  }, 60_000);
});
