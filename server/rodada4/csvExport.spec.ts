// @vitest-environment node
import { describe, expect, it } from "vitest";
import { escapeCsvCell, rowsToCsv } from "./csvExport";

describe("export CSV seguro", () => {
  it("escapa aspas, vírgulas e quebras de linha (RFC 4180)", () => {
    const { csv } = rowsToCsv([{ nome: 'Ana "Exemplo", Silva', nota: "linha1\nlinha2" }]);
    expect(csv).toContain('"Ana ""Exemplo"", Silva"');
    expect(csv).toContain('"linha1\nlinha2"');
    expect(csv.startsWith("\uFEFFnome,nota\r\n")).toBe(true);
  });

  it("neutraliza formula injection", () => {
    expect(escapeCsvCell("=2+2")).toBe("'=2+2");
    expect(escapeCsvCell("  @SUM(A1:A9)")).toBe("'  @SUM(A1:A9)");
    expect(escapeCsvCell("-cmd")).toBe("'-cmd");
    expect(escapeCsvCell("texto normal")).toBe("texto normal");
  });

  it("remove coluna sensível mesmo se pedida, e mascara CPF em valor", () => {
    const result = rowsToCsv(
      [{ nome: "Exemplo", cpf_hash: "abc123", documento: "123.456.789-09", obs: "123.456.789-09" }],
      ["nome", "cpf_hash", "documento", "obs"],
    );
    expect(result.columns).toEqual(["nome", "obs"]);
    expect(result.droppedColumns).toEqual(["cpf_hash", "documento"]);
    expect(result.csv).not.toContain("abc123");
    expect(result.csv).not.toContain("123.456.789-09");
    expect(result.csv).toContain("***.***.***-**");
  });

  it("neutraliza fórmula após quebra de linha/BOM e mascara CPF embutido", () => {
    expect(escapeCsvCell("\n=cmd|calc")).toContain("'\n=cmd");
    expect(escapeCsvCell("\uFEFF@SUM(A1)")).toContain("'\uFEFF@SUM");
    expect(escapeCsvCell("doc 123.456.789-09 fim")).toBe("doc ***.***.***-** fim");
  });

  it("remove colunas pessoais (email, rg, nascimento) do export público", () => {
    const result = rowsToCsv([{ nome: "a", email: "x@y.z", rg: "1", data_nascimento: "2000-01-01", telefone: "9" }]);
    expect(result.columns).toEqual(["nome"]);
    expect(result.csv).not.toContain("x@y.z");
    expect(result.csv).not.toContain("2000-01-01");
  });

  it("nulo vira vazio e data vira ISO", () => {
    expect(escapeCsvCell(null)).toBe("");
    expect(escapeCsvCell(new Date("2025-01-02T03:04:05Z"))).toBe("2025-01-02T03:04:05.000Z");
  });
});
