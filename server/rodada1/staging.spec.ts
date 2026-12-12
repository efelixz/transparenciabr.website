import { describe, expect, it } from "vitest";
// Script .mjs sem tipos; testamos só as funções puras exportadas.
// @ts-expect-error módulo JS do staging
import { buildComposeYaml, detectarFerramentas, parseArgs, redactUrl } from "../../scripts/rodada1-staging.mjs";

describe("script de staging rodada1", () => {
  it("parseia comandos e rejeita comando inválido", () => {
    expect(parseArgs([])).toEqual({ comando: "check", sampleOfficial: false });
    expect(parseArgs(["up", "--sample-official"])).toEqual({ comando: "up", sampleOfficial: true });
    expect(() => parseArgs(["deploy"])).toThrow(/inválido/);
  });

  it("compose gerado é loopback, portas isoladas e sem senha literal", () => {
    const yaml: string = buildComposeYaml({ pgPort: 55432, redisPort: 56379 });
    expect(yaml).toContain("127.0.0.1:55432:5432");
    expect(yaml).toContain("127.0.0.1:56379:6379");
    expect(yaml).toContain("${RODADA1_PG_PASSWORD}");
    expect(yaml).not.toMatch(/POSTGRES_PASSWORD:\s*(?!\$)\S+/);
    expect(yaml).toContain("postgres:17");
    expect(yaml).toContain("redis:7-alpine");
  });

  it("redige senha em URL", () => {
    expect(redactUrl("postgresql://user:segredo@127.0.0.1:55432/db")).toBe(
      "postgresql://user:***@127.0.0.1:55432/db",
    );
  });

  it("detecção: sem docker e sem binários = bloqueado; com docker = container", () => {
    const nada = detectarFerramentas(() => null);
    expect(nada.modo).toBe("bloqueado");
    const comDocker = detectarFerramentas((binario: string) => (binario === "docker" ? "/usr/bin/docker" : null));
    expect(comDocker.modo).toBe("container");
    const comBinarios = detectarFerramentas((binario: string) =>
      ["initdb", "postgres", "redis-server"].includes(binario) ? `/usr/bin/${binario}` : null,
    );
    expect(comBinarios.modo).toBe("binarios");
  });
});
