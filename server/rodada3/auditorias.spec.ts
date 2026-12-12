// @vitest-environment node
import { describe, expect, it } from "vitest";
import {
  montarAuditorias,
  parseAuditoriasJson,
  rotuloPublicoAuditoria,
  validarAuditoria,
  type Auditoria,
} from "./auditorias";
import type { FonteOficial } from "./fonte";

const FONTE: FonteOficial = {
  nome: "TCU — acórdãos (fixture de teste)",
  url: "https://pesquisa.apps.tcu.gov.br/",
  coletadoEm: "2026-12-12",
};

const BASE: Auditoria = {
  id: "aud-1",
  orgaoAuditor: "TCU",
  numero: "TC 000.000/2026-0",
  titulo: "Fiscalização de exemplo",
  orgaoAuditado: "Órgão de Exemplo",
  status: "relatorio-publicado",
  achadosResumo: "O relatório apontou falhas de controle interno.",
  contraditorio: { status: "aguardando" },
  documentoPrimario: { titulo: "Acórdão de exemplo", url: "https://pesquisa.apps.tcu.gov.br/doc", data: "2026-06-01" },
  fonte: FONTE,
};

describe("guardas de auditoria (item 12)", () => {
  it("auditoria completa com documento e contraditório passa", () => {
    expect(validarAuditoria(BASE)).toEqual([]);
  });

  it("gestor sem documento primário é recusado", () => {
    const semDoc: Auditoria = {
      ...BASE,
      documentoPrimario: undefined,
      gestor: { nome: "Pessoa Exemplo", cargo: "secretário", vinculoNoDocumento: true },
    };
    expect(validarAuditoria(semDoc).join(" ")).toMatch(/sem documento primário/);
  });

  it("gestor não nomeado no documento é recusado mesmo com documento", () => {
    const contexto: Auditoria = {
      ...BASE,
      gestor: { nome: "Pessoa Exemplo", cargo: "secretário", vinculoNoDocumento: false },
    };
    expect(validarAuditoria(contexto).join(" ")).toMatch(/não nomeado no documento/);
  });

  it("linguagem de condenação sem julgamento é recusada", () => {
    const acusatoria: Auditoria = { ...BASE, achadosResumo: "O gestor desviou recursos do programa." };
    expect(validarAuditoria(acusatoria).join(" ")).toMatch(/auditoria não é condenação/);
  });

  it("status julgada exige documento; com documento, resumo pode citar a decisão", () => {
    expect(validarAuditoria({ ...BASE, status: "julgada", documentoPrimario: undefined }).join(" ")).toMatch(/julgada/);
    expect(
      validarAuditoria({ ...BASE, status: "julgada", achadosResumo: "O tribunal julgou as contas irregulares." }),
    ).toEqual([]);
  });

  it("contraditório apresentado exige resumo ou URL", () => {
    expect(validarAuditoria({ ...BASE, contraditorio: { status: "apresentado" } }).join(" ")).toMatch(/contraditório/);
  });

  it("rótulo público é neutro e carrega status + aviso", () => {
    const rotulo = rotuloPublicoAuditoria(BASE);
    expect(rotulo).toMatch(/relatório publicado/);
    expect(rotulo).toMatch(/achado não é condenação/);
    expect(rotulo).toMatch(/aguardada/);
  });

  it("parser conta rejeitadas e montagem descarta inválidas", () => {
    const { auditorias, rejeitadas } = parseAuditoriasJson(
      [
        { id: "a1", numero: "1", titulo: "T", orgaoAuditado: "Órgão", status: "em-andamento" },
        { id: "", numero: "", titulo: "", orgaoAuditado: "" },
      ],
      "CGU",
      { nome: "CGU e-Aud (fixture)", url: "https://eaud.cgu.gov.br/", coletadoEm: "2026-12-12" },
    );
    expect(auditorias).toHaveLength(1);
    expect(rejeitadas).toBe(1);
    expect(montarAuditorias([BASE, { ...BASE, id: "x", fonte: { nome: "n", url: "https://noticia.example.com", coletadoEm: "2026-12-12" } }]).descartadasInvalidas).toBe(1);
  });
});
