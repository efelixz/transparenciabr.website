import { describe, expect, it } from "vitest";
import { resumirSupersalarios } from "./folha";

const TETO = { tetoCents: 4_636_619, fonte: "Subsídio STF (teste)", fonteUrl: "https://portal.stf.jus.br/x", vigencia: "2026" };
const reg = (extra: Record<string, unknown> = {}) => ({
  nomePublicado: "Exemplo Publicado", orgao: "Órgão X", cargo: "Cargo Y",
  periodo: "2026-11", brutoCents: 5_000_000,
  fonteUrl: "https://transparencia.exemplo.gov.br/folha", ...extra,
});

describe("Folha / supersalários", () => {
  it("acima do teto só com fonte oficial; excesso calculado; ressalva presente", () => {
    const r = resumirSupersalarios([reg()], TETO);
    expect(r.status).toBe("ok");
    expect(r.dados.acimaDoTeto[0]).toMatchObject({ excessoCents: 363_381, totalCents: 5_000_000 });
    expect(r.limitacoes.join(" ")).toMatch(/triagem/i);
  });

  it("dentro do teto não aparece; indenizatório entra na triagem declarada", () => {
    const r = resumirSupersalarios([
      reg({ brutoCents: 4_000_000 }),
      reg({ nomePublicado: "Com Indenização", brutoCents: 4_600_000, indenizatorioCents: 100_000 }),
    ], TETO);
    expect(r.dados.acimaDoTeto.map((i) => i.nomePublicado)).toEqual(["Com Indenização"]);
  });

  it("sem fonte oficial descarta e conta; dado pessoal extra nunca sai", () => {
    const r = resumirSupersalarios([
      reg({ fonteUrl: "https://blog.exemplo.com/folha" }),
      reg({ cpf: "000.000.000-00", endereco: "Rua X" }),
    ], TETO);
    expect(r.dados.descartadosSemFonteOficial).toBe(1);
    expect(JSON.stringify(r.dados)).not.toContain("000.000.000-00");
    expect(JSON.stringify(r.dados)).not.toContain("Rua X");
  });

  it("vazio é lacuna de coleta, não atestado; teto padrão cobra confirmação", () => {
    const r = resumirSupersalarios([]);
    expect(r.status).toBe("lacuna");
    expect(r.lacunas.join(" ")).toMatch(/Diário Oficial/);
    expect(r.lacunas.join(" ")).toMatch(/não prova/);
  });
});
