import { describe, expect, it } from "vitest";
import {
  carregarLicitacoesPncp, estadoLicitacao, filtrarLicitacoesDaCidade,
  gerarAlertasLicitacoes, parseContratacaoPncp,
} from "./licitacoes";

// FIXTURE FICTÍCIA no formato PNCP: órgão, valores e datas inventados p/ teste.
const bruta = {
  numeroControlePNCP: "12345678000190-1-000007/2026",
  anoCompra: 2026, sequencialCompra: 7,
  objetoCompra: "Aquisição fictícia de merenda escolar",
  modalidadeNome: "Pregão eletrônico",
  valorTotalEstimado: 150000, valorTotalHomologado: null,
  dataPublicacaoPncp: "2026-12-01T00:00:00",
  dataAberturaProposta: "2026-12-10", dataEncerramentoProposta: "2026-12-20",
  situacaoCompraNome: "Divulgada no PNCP",
  orgaoEntidade: { cnpj: "12.345.678/0001-90", razaoSocial: "Prefeitura Fictícia" },
  unidadeOrgao: { ufSigla: "SP", municipioNome: "Cidade Fictícia", codigoIbge: "3550308" },
};

describe("item 7 — licitações PNCP da cidade", () => {
  it("parser normaliza valor/prazo/modalidade e monta URL PNCP", () => {
    const lic = parseContratacaoPncp(bruta);
    expect(lic).toMatchObject({ modalidade: "Pregão eletrônico", valorEstimado: 150000, municipioIbgeId: 3550308, uf: "SP" });
    expect(lic.fonteUrl).toBe("https://pncp.gov.br/app/editais/12345678000190/2026/7");
    expect(estadoLicitacao(lic, "2026-12-12")).toBe("aberta");
    expect(estadoLicitacao(lic, "2026-12-21")).toBe("encerrada");
  });

  it("vencedor só com resultado publicado com fonte; homologado sozinho não nomeia", () => {
    const semResultado = parseContratacaoPncp({ ...bruta, valorTotalHomologado: 140000, situacaoCompraNome: "Homologada" });
    expect(semResultado.vencedor).toBeNull();
    expect(semResultado.lacunas.join(" ")).toMatch(/vencedor só aparece/);
    const comResultado = parseContratacaoPncp(bruta, {
      fornecedorNome: "Fornecedora Fictícia LTDA", fornecedorCnpj: "00000000000100", valorHomologado: 140000,
      fonte: { nome: "PNCP fictício", url: "https://example.gov.br/resultado", tipo: "oficial", coletadoEm: "2026-12-12" },
    });
    expect(comResultado.vencedor?.fornecedorNome).toMatch(/Fictícia/);
  });

  it("identificador divergente lança; campo ausente vira lacuna, não zero", () => {
    expect(() => parseContratacaoPncp({ ...bruta, sequencialCompra: 8 })).toThrow(/diverge/);
    const lic = parseContratacaoPncp({ ...bruta, valorTotalEstimado: null, dataEncerramentoProposta: null, modalidadeNome: null });
    expect(lic.valorEstimado).toBeNull();
    expect(estadoLicitacao(lic, "2026-12-12")).toBe("sem_prazo_publicado");
    expect(lic.lacunas.length).toBeGreaterThanOrEqual(3);
  });

  it("filtro por cidade: IBGE casa; nome só quando falta IBGE e fica rotulado", () => {
    const comIbge = parseContratacaoPncp(bruta);
    const semIbge = parseContratacaoPncp({
      ...bruta, numeroControlePNCP: "12345678000190-1-000008/2026", sequencialCompra: 8,
      unidadeOrgao: { ufSigla: "SP", municipioNome: "Cidade Ficticia" },
    });
    const outra = parseContratacaoPncp({
      ...bruta, numeroControlePNCP: "12345678000190-1-000009/2026", sequencialCompra: 9,
      unidadeOrgao: { ufSigla: "RJ", municipioNome: "Cidade Fictícia", codigoIbge: "3304557" },
    });
    const resultado = filtrarLicitacoesDaCidade([comIbge, semIbge, outra], {
      uf: "SP", municipioIbgeId: 3550308, municipioNome: "Cidade Fictícia",
    });
    expect(resultado.map((r) => r.correspondencia)).toEqual(["ibge", "nome"]);
  });

  it("loader descarta inválidos contando; alerta local deduplica e não envia fora", async () => {
    const { licitacoes, descartados } = await carregarLicitacoesPncp({
      fetchJson: async () => ({ data: [bruta, { lixo: true }] }),
      url: "https://example.gov.br/pncp-ficticio",
    });
    expect(licitacoes).toHaveLength(1);
    expect(descartados).toBe(1);
    const assinatura = {
      id: "s1", usuarioId: "u1", uf: "SP", municipioIbgeId: 3550308, palavraChave: "merenda",
      canal: "interno" as const, status: "ativa" as const, optInEm: "2026-12-01",
    };
    const alertas = gerarAlertasLicitacoes({ assinaturas: [assinatura], licitacoes, hoje: "2026-12-12" });
    expect(alertas).toHaveLength(1);
    expect(alertas[0]).toMatchObject({ status: "pendente-interna", envioExterno: "nenhum" });
    expect(gerarAlertasLicitacoes({ assinaturas: [assinatura], licitacoes, hoje: "2026-12-12", existentes: alertas })).toHaveLength(0);
    expect(gerarAlertasLicitacoes({ assinaturas: [{ ...assinatura, status: "cancelada" }], licitacoes, hoje: "2026-12-12" })).toHaveLength(0);
  });
});
