import { describe, expect, it } from "vitest";
import type { CuratedScandalDossier } from "@shared/api";
import { CURATED_SCANDAL_DOSSIERS } from "../data/curatedScandalDossiers";
import {
  assertDossierPublishable,
  evaluateDossierReadiness,
  PERSON_STATUS_LABELS,
} from "./curatedDossierModel";

function completeDossier(): CuratedScandalDossier {
  return {
    id: "caso-teste",
    titulo: "Caso teste",
    tema: "teste",
    reviewStatus: "dossie_confirmado",
    publicavelComoDossie: true,
    presuncaoInocencia: "Presunção de inocência registrada.",
    resumoDocumentado: "Resumo só com fato documentado.",
    documentos: [
      {
        id: "doc-1",
        titulo: "Decisão judicial",
        orgao: "STF",
        tipo: "decisao_judicial",
        data: "2026-01-10",
        url: "https://example.gov.br/decisao",
        dataColeta: "2026-12-12",
        sustenta: "Prisão preventiva do investigado.",
        primario: true,
      },
    ],
    pessoas: [
      {
        nome: "Pessoa Exemplo",
        tipo: "pessoa",
        papelDocumentado: "Investigada segundo a decisão.",
        status: "investigado",
        documentIds: ["doc-1"],
      },
    ],
    linhaDoTempo: [
      { data: "2026-01-10", titulo: "Decisão", descricao: "Cautelar decretada.", documentId: "doc-1" },
    ],
    contraditorio: [
      {
        referenteA: "Pessoa Exemplo",
        tipo: "resposta_defesa",
        texto: "Defesa nega irregularidades.",
        data: "2026-01-11",
      },
    ],
    lacunas: [],
    revisao: {
      autor: "Curador A",
      autorData: "2026-12-12",
      revisor: "Revisor B",
      revisorData: "2026-12-12",
      itens: {
        documentoPrimarioConferido: true,
        vinculoPessoaDocumentoConferido: true,
        statusPorPessoaConferido: true,
        contraditorioRegistrado: true,
        presuncaoInocenciaVisivel: true,
        rotulosSemAcusacaoIndevida: true,
      },
    },
    ultimaCuradoria: "2026-12-12",
  };
}

describe("gate de dossiê confirmado", () => {
  it("aprova dossiê completo com revisão dupla distinta", () => {
    const dossier = completeDossier();
    expect(evaluateDossierReadiness(dossier)).toEqual({ ready: true, missing: [] });
    expect(() => assertDossierPublishable(dossier)).not.toThrow();
  });

  it("quem monta não aprova o próprio dossiê", () => {
    const dossier = completeDossier();
    dossier.revisao.revisor = "Curador A";
    const result = evaluateDossierReadiness(dossier);
    expect(result.ready).toBe(false);
    expect(result.missing.join(" ")).toMatch(/quem monta não pode aprovar/);
  });

  it("denunciado/condenado sem documento do tipo certo não passa", () => {
    const denunciado = completeDossier();
    denunciado.pessoas[0].status = "denunciado";
    denunciado.documentos[0].tipo = "nota_oficial";
    expect(evaluateDossierReadiness(denunciado).missing.join(" ")).toMatch(/denunciado/);

    const condenado = completeDossier();
    condenado.pessoas[0].status = "condenado";
    condenado.documentos[0].tipo = "nota_oficial";
    expect(evaluateDossierReadiness(condenado).missing.join(" ")).toMatch(/condenado/);
  });

  it("acusação sem documento primário e sem contraditório é bloqueada", () => {
    const dossier = completeDossier();
    dossier.documentos[0].primario = false;
    dossier.contraditorio = [];
    const missing = evaluateDossierReadiness(dossier).missing.join(" ");
    expect(missing).toMatch(/documento primário/);
    expect(missing).toMatch(/contraditório/);
  });

  it("marco de linha do tempo sem documento é bloqueado", () => {
    const dossier = completeDossier();
    dossier.linhaDoTempo[0].documentId = "inexistente";
    expect(evaluateDossierReadiness(dossier).ready).toBe(false);
  });
});

describe("semente curada Banco Master / INSS / históricos", () => {
  it("nenhum dossiê da semente está publicável como confirmado", () => {
    for (const dossier of CURATED_SCANDAL_DOSSIERS) {
      expect(dossier.publicavelComoDossie).toBe(false);
      expect(dossier.reviewStatus).not.toBe("dossie_confirmado");
      expect(evaluateDossierReadiness(dossier).ready).toBe(false);
      expect(() => assertDossierPublishable(dossier)).toThrow();
      expect(dossier.presuncaoInocencia).toMatch(/não significa culpa/);
      expect(dossier.lacunas.length).toBeGreaterThan(0);
    }
  });

  it("Master e INSS têm documentos primários oficiais com URL e datas", () => {
    for (const id of ["banco-master-compliance-zero", "inss-sem-desconto"]) {
      const dossier = CURATED_SCANDAL_DOSSIERS.find((item) => item.id === id)!;
      const primary = dossier.documentos.filter((doc) => doc.primario);
      expect(primary.length).toBeGreaterThanOrEqual(4);
      for (const doc of primary) {
        expect(doc.url).toMatch(/^https:\/\//);
        expect(doc.data).toMatch(/^\d{4}-\d{2}-\d{2}$/);
        expect(doc.dataColeta).toBe("2026-12-12");
      }
      // Ninguém rotulado condenado nos casos atuais.
      expect(dossier.pessoas.some((person) => person.status === "condenado")).toBe(false);
    }
  });

  it("INSS: denunciados aguardam a peça da PGR (gate aponta a lacuna)", () => {
    const inss = CURATED_SCANDAL_DOSSIERS.find((item) => item.id === "inss-sem-desconto")!;
    const missing = evaluateDossierReadiness(inss).missing.join(" ");
    expect(missing).toMatch(/Alessandro Stefanutto.*denunciado/);
    expect(missing).toMatch(/revisão dupla pendente/);
  });

  it("históricos distinguem condenação, absolvição e anulação", () => {
    expect(PERSON_STATUS_LABELS.condenado).toMatch(/decisão judicial/);
    expect(PERSON_STATUS_LABELS.anulado).toMatch(/anulada/);
    const lava = CURATED_SCANDAL_DOSSIERS.find((item) => item.id === "lava-jato-petrolao-historico")!;
    expect(lava.pessoas[0].status).toBe("anulado");
  });
});
