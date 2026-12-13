import { render, screen } from "@testing-library/react";
import { describe, expect, it } from "vitest";
import { Ficha30Segundos, PatrimonioEntreMandatos, PresencaReal,
         QuemFinanciaQuem, VotoDecisivo } from "./PoliticoProfundidade";

// Fixtures sintéticas de apresentação (não são dados reais).
const FONTE = { nome: "Órgão oficial de teste", url: "https://www.gov.br/teste", coletadoEm: "2026-12-12" };

describe("componentes lista4/rodada2", () => {
  it("6 · ficha: dado e lacuna lado a lado, cobertura declarada", () => {
    render(<Ficha30Segundos dados={{
      status: "parcial", aviso: "Só entra o que tem fonte oficial.",
      campos: [
        { chave: "cargoAtual", rotulo: "Cargo atual", status: "disponivel", valor: "Deputada Federal", fonte: FONTE },
        { chave: "mandatoFim", rotulo: "Fim do mandato", status: "lacuna",
          lacuna: { status: "sem-dado", motivo: "não consta em fonte oficial carregada" } }],
      indicadores: [],
      cobertura: { disponiveis: 1, total: 2, percentual: 50, formula: "cobertura da ficha, não nota" },
    }} />);
    expect(screen.getByText(/Deputada Federal/)).toBeTruthy();
    expect(screen.getByText(/O que falta \(lacunas visíveis\)/)).toBeTruthy();
    expect(screen.getByText(/não consta em fonte oficial/)).toBeTruthy();
    expect(screen.getByText(/1 de 2 \(50%\)/)).toBeTruthy();
  });

  it("7 · patrimônio bloqueado sem vínculo TSE mostra lacuna, sem valores", () => {
    render(<PatrimonioEntreMandatos dados={{
      status: "bloqueado-sem-vinculo-tse", declaracoes: [], variacoes: [],
      lacuna: { status: "indisponivel", motivo: "Sem vínculo TSE verificado: lacuna total." },
      limitacoes: ["Valores declarados pelo próprio candidato ao TSE."],
    }} />);
    expect(screen.getByText(/Sem vínculo TSE verificado/)).toBeTruthy();
    expect(screen.getByText(/declarados pelo próprio candidato/)).toBeTruthy();
  });

  it("8 · rede com aviso de não-acusação, PF/PJ separados, sem documento", () => {
    render(<QuemFinanciaQuem dados={{
      status: "ok", aviso: "Relação documentada não é acusação.",
      arestas: [{ doadorNome: "Maria Teste", doadorTipo: "PF", candidatoNome: "Candidata Teste",
                  valor: 10000, ano: 2022, fonte: FONTE }],
      doadoresPF: [{ chave: "PF:maria teste", nome: "Maria Teste", total: 10000 }],
      doadoresPJ: [], totais: { PF: 10000, PJ: 0, geral: 10000, arestas: 1 }, lacuna: null,
    }} />);
    expect(screen.getByText(/não é acusação/)).toBeTruthy();
    expect(screen.getByText(/Doadores pessoa física/)).toBeTruthy();
    expect(screen.getByText(/documento nunca é exibido/)).toBeTruthy();
  });

  it("9 · presença sem denominador: percentual não calculado, nunca inferido de voto", () => {
    render(<PresencaReal dados={{
      status: "ok", casa: "Câmara (teste)", periodoRotulo: "2026",
      sessoes: [{ data: "2026-02-03", situacao: "presente", fonte: FONTE }],
      contagens: { presente: 1, ausente: 0 },
      percentualPresenca: null, percentualMotivo: "Sem denominador oficial: percentual = null.",
      formula: "presente ÷ total oficial × 100", lacuna: null,
      aviso: "Votar não é usado para inferir presença.",
    }} />);
    expect(screen.getByText(/Percentual de presença não calculado/)).toBeTruthy();
    expect(screen.getByText(/Sem denominador oficial/)).toBeTruthy();
    expect(screen.queryByText(/Presença: \d/)).toBeNull();
  });

  it("10 · decisivo, não decisivo e indeterminado ditos em texto", () => {
    render(<VotoDecisivo dados={{
      status: "ok", aviso: "Decisivo é só matemática do placar.", lacuna: null,
      resumo: { votacoes: 2, decisivas: 1, naoDecisivas: 0, indeterminadas: 1 },
      avaliacoes: [
        { id: "v1", titulo: "Matéria A", data: "2026-03-10", placar: { sim: 257, nao: 256 },
          votoParlamentar: "sim", decisivo: true, motivo: "Remover o voto muda o resultado.",
          formula: "257 sim × 256 não; sem o voto: 256 × 256", fonte: FONTE },
        { id: "v2", titulo: "Matéria B", data: null, placar: { sim: 300, nao: 200 },
          votoParlamentar: "sim", decisivo: null,
          motivo: "Sem regra de maioria conhecida: não afirmamos decisividade.",
          formula: null, fonte: null }],
    }} />);
    expect(screen.getByText("Voto decisivo")).toBeTruthy();
    expect(screen.getByText(/Matéria A/)).toBeTruthy();
    expect(screen.getByText("Decisividade indeterminada")).toBeTruthy();
    expect(screen.getByText(/Matéria B/)).toBeTruthy();
    expect(screen.getByText(/1 decisiva\(s\)/)).toBeTruthy();
  });
});
