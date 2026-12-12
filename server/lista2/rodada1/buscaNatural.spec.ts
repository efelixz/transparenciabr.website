import { describe, expect, it } from "vitest";
import { interpretarPergunta, responderPergunta } from "./buscaNatural";

describe("interpretarPergunta (determinístico, sem IA)", () => {
  it("quem votou contra a PEC 26/2026", () => {
    expect(interpretarPergunta("Quem votou contra a PEC 26/2026?")).toMatchObject({
      intencao: "votacao_proposicao",
      proposicao: { tipo: "PEC", numero: 26, ano: 2026 },
      posicao: "contra",
    });
  });
  it("quanto São Paulo gastou em contratos em 2025", () => {
    expect(interpretarPergunta("Quanto São Paulo gastou em contratos em 2025?")).toMatchObject({
      intencao: "contratos_localidade", localidadeTermo: "São Paulo", ano: 2025,
    });
  });
  it("imposto, teto e empresa por CNPJ", () => {
    expect(interpretarPergunta("Para onde vai meu imposto?").intencao).toBe("imposto_funcao");
    expect(interpretarPergunta("Quem ganha acima do teto constitucional?").intencao).toBe("supersalarios");
    expect(interpretarPergunta("Quanto a empresa 83.074.302/0001-31 recebeu em contratos?")).toMatchObject({
      intencao: "empresa_contratada", cnpj: "83074302000131",
    });
  });
  it("fora de escopo não finge entender", () => {
    expect(interpretarPergunta("Qual o sentido da vida?").intencao).toBe("fora_de_escopo");
  });
});

describe("responderPergunta", () => {
  it("fora de escopo lista o que sabe responder", async () => {
    const r = await responderPergunta("Vai chover amanhã?");
    expect(r.status).toBe("lacuna");
    expect(r.dados.perguntasSuportadas.length).toBeGreaterThan(3);
  });
  it("sem loader de votos: lacuna, não lista vazia como fato", async () => {
    const r = await responderPergunta("Quem votou contra a PEC 26/2026?");
    expect(r.status).toBe("lacuna");
    expect(r.lacunas.join(" ")).toMatch(/não ligado/);
  });
  it("com votos importados filtra posição e cita fonte/período", async () => {
    const r = await responderPergunta("Quem votou contra a PEC 26/2026?", {
      carregarVotos: async () => [
        { nome: "A", voto: "contra", casa: "camara", dataVotacao: "2026-03-10", fonteUrl: "https://dadosabertos.camara.leg.br/x" },
        { nome: "B", voto: "a_favor", casa: "camara", dataVotacao: "2026-03-10", fonteUrl: "https://dadosabertos.camara.leg.br/x" },
      ],
    });
    expect(r.status).toBe("ok");
    expect((r.dados.resultado as { votos: unknown[] }).votos).toHaveLength(1);
    expect(r.periodo).toContain("2026-03-10");
  });
  it("localidade ambígua não calcula total", async () => {
    const r = await responderPergunta("Quanto Santa Cruz gastou em contratos?", {
      carregarContratosLocalidade: async () => ({
        localidadeResolvida: null, candidatosAmbiguos: ["Santa Cruz/RN", "Santa Cruz/PE"],
        totalCents: null, contratos: 0, periodo: null, cobertura: null,
        fonte: "PNCP", fonteUrl: "https://pncp.gov.br/",
      }),
    });
    expect(r.status).toBe("parcial");
    expect(r.lacunas.join(" ")).toMatch(/Santa Cruz\/RN/);
  });
});
