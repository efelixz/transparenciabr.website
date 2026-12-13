// @vitest-environment node
import { describe, expect, it } from "vitest";
import {
  montarCatalogoCursos,
  parseCursosCsv,
  situacaoCurso,
  validarCurso,
  type CursoGratuito,
} from "./cursosGratuitos";
import type { FonteOficial } from "../../rodada3/fonte";

// Fixture sintética (não é curso real).
const FONTE: FonteOficial = {
  nome: "Órgão oficial (fixture de teste)",
  url: "https://www.gov.br/fixture",
  coletadoEm: "2026-12-13",
};

function curso(parcial: Partial<CursoGratuito> = {}): CursoGratuito {
  return {
    titulo: "Curso Fixture",
    orgaoOfertante: "Órgão Fixture",
    modalidade: "online",
    cargaHorariaHoras: 20,
    certificado: "sim",
    inscricaoUrl: "https://www.gov.br/fixture/inscricao",
    gratuito: true,
    inscricoesAte: "2027-01-31",
    fonte: FONTE,
    ...parcial,
  };
}

describe("cursos gratuitos (item 16)", () => {
  it("valida fonte oficial, gratuidade declarada e link oficial de inscrição", () => {
    expect(validarCurso(curso())).toEqual([]);
    expect(validarCurso(curso({ gratuito: false as unknown as true })).join(" ")).toMatch(/gratuidade/);
    expect(validarCurso(curso({ inscricaoUrl: "https://exemplo.com/inscricao" })).join(" ")).toMatch(/inscrição/);
    expect(validarCurso(curso({ fonte: { ...FONTE, url: "https://exemplo.com" } })).join(" ")).toMatch(/fonte/);
    expect(validarCurso(curso({ cargaHorariaHoras: -5 })).join(" ")).toMatch(/carga horária/);
    expect(validarCurso(curso({ inscricoesAte: "31/01/2027" })).join(" ")).toMatch(/prazo/);
  });

  it("expirado é rotulado e separado; sem prazo não vira 'inscrições abertas'", () => {
    const hoje = "2026-12-13";
    expect(situacaoCurso(curso({ inscricoesAte: "2026-12-12" }), hoje)).toBe("expirado");
    expect(situacaoCurso(curso({ inscricoesAte: "2026-12-13" }), hoje)).toBe("vigente");
    expect(situacaoCurso(curso({ inscricoesAte: undefined }), hoje)).toBe("sem-prazo-informado");

    const catalogo = montarCatalogoCursos(
      [
        curso({ titulo: "Vigente Fixture" }),
        curso({ titulo: "Expirado Fixture", inscricoesAte: "2026-01-01" }),
        curso({ titulo: "Sem Prazo Fixture", inscricoesAte: undefined }),
      ],
      hoje,
    );
    expect(catalogo.vigentes.map((c) => c.titulo)).toEqual(["Vigente Fixture"]);
    expect(catalogo.expirados[0].situacao).toBe("expirado");
    expect(catalogo.semPrazoInformado).toHaveLength(1);
    expect(catalogo.lacuna).toBeNull();
  });

  it("sem coleta é lacuna explícita, nunca catálogo vazio mudo nem curso inventado", () => {
    const catalogo = montarCatalogoCursos([], "2026-12-13");
    expect(catalogo.vigentes).toEqual([]);
    expect(catalogo.lacuna?.motivo).toMatch(/não significa que não existam/);
  });

  it("parser CSV rejeita pago/sem gratuidade e link não oficial; certificado vazio é não-informado", () => {
    const csv = [
      "titulo;orgao;modalidade;carga_horaria_horas;certificado;inscricao_url;gratuito;inscricoes_ate",
      "Curso A Fixture;Órgão Fixture;online;40;sim;https://www.gov.br/a;sim;31/01/2027",
      "Curso B Fixture;Órgão Fixture;online;40;;https://www.gov.br/b;sim;",
      "Curso Pago Fixture;Órgão Fixture;online;40;sim;https://www.gov.br/c;nao;2027-01-31",
      "Curso Golpe Fixture;Terceiro;online;40;sim;https://exemplo.com/d;sim;2027-01-31",
    ].join("\n");
    const { cursos, rejeitados } = parseCursosCsv(csv, FONTE);
    expect(cursos).toHaveLength(2);
    expect(rejeitados).toBe(2);
    expect(cursos[0].inscricoesAte).toBe("2027-01-31");
    expect(cursos[1].certificado).toBe("nao-informado-na-fonte");
    expect(cursos[1].inscricoesAte).toBeUndefined();
  });
});
