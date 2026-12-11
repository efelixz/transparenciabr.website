import { describe, expect, it } from "vitest";
import { parseRemunerationCsv } from "./importRemuneration";

const header = "periodo;esfera;orgao;nome;cargo;remuneracao_bruta;indenizacoes";

describe("parseRemunerationCsv", () => {
  it("reads semicolon-delimited rows with Brazilian money formats", () => {
    const rows = parseRemunerationCsv(`${header}\n2026-03;executivo;Órgão X;Fulano;Diretor;46.366,19;1.000,00\n`);
    expect(rows).toEqual([{ period: "2026-03", sphere: "executivo", organization: "Órgão X", personName: "Fulano", roleTitle: "Diretor", grossCents: 4_636_619, indemnityCents: 100_000 }]);
  });

  it("accepts comma-delimited files and blank indemnities", () => {
    const rows = parseRemunerationCsv("periodo,esfera,orgao,nome,cargo,remuneracao_bruta,indenizacoes\n2026-03,judiciario,Tribunal,Beltrana,Juíza,40000.00,\n");
    expect(rows[0].indemnityCents).toBe(0);
    expect(rows[0].grossCents).toBe(4_000_000);
  });

  it("names the line and column when a row is invalid", () => {
    expect(() => parseRemunerationCsv(`${header}\n2026-03;federal;Órgão;Fulano;Cargo;1,00;0\n`)).toThrow(/Linha 2: esfera inválida/);
    expect(() => parseRemunerationCsv(`${header}\n2026-13;executivo;Órgão;Fulano;Cargo;1,00;0\n`)).toThrow(/Linha 2/);
  });

  it("refuses files without the required columns", () => {
    expect(() => parseRemunerationCsv("periodo;nome\n2026-03;Fulano\n")).toThrow(/Colunas ausentes/);
  });
});
