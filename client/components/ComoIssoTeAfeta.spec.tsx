import { render, screen } from "@testing-library/react";
import { describe, expect, it } from "vitest";
import ComoIssoTeAfeta from "./ComoIssoTeAfeta";

describe("ComoIssoTeAfeta", () => {
  it("shows honest insufficient state without inventing impact", () => {
    render(<ComoIssoTeAfeta data={{ completeness: "insuficiente" }} />);
    expect(screen.getByText(/Ainda não há dados suficientes/)).toBeTruthy();
    expect(screen.queryByText(/Quem ganhou/)).toBeNull();
  });

  it("separates fact from inference and shows local sections", () => {
    render(
      <ComoIssoTeAfeta
        data={{
          completeness: "parcial",
          status: "Compra contratada",
          naSuaCidade: [{ text: "Contrato publicado para São Paulo · SP.", evidence: "fato" }],
          quemGanhou: [{ text: "Fornecedor vencedor recebe pelo contrato.", evidence: "fato" }],
          noSeuBolso: [{ text: "Custo por habitante depende da população oficial do período.", evidence: "inferencia" }],
          incertezas: ["Finalidade detalhada não consta na importação atual."],
        }}
      />,
    );
    expect(screen.getByText("Na sua cidade")).toBeTruthy();
    expect(screen.getByText("Quem ganhou")).toBeTruthy();
    expect(screen.getAllByText("Fato com fonte").length).toBeGreaterThan(0);
    expect(screen.getByText("Inferência a partir dos dados")).toBeTruthy();
    expect(screen.getByText(/Finalidade detalhada/)).toBeTruthy();
  });

  it("shows per-capita cost only with same-year official population, with the formula", () => {
    render(
      <ComoIssoTeAfeta
        data={{
          completeness: "parcial",
          oQueAconteceu: [{ text: "Contrato publicado.", evidence: "fato" }],
          custoPorHabitante: {
            status: "ok",
            valorTotal: 11000000,
            ano: 2024,
            habitantes: 1100000,
            porHabitante: 10,
            municipioNome: "Município de Teste (SP)",
            fontePopulacao: { nome: "IBGE · Estimativas da população residente (SIDRA 6579/9324)", url: "https://servicodados.ibge.gov.br" },
          },
        }}
      />,
    );
    expect(screen.getByRole("heading", { name: "Custo por habitante" })).toBeTruthy();
    expect(document.body.textContent).toMatch(/1\.100\.000 habitantes estimados pelo IBGE para 2024/);
    expect(document.body.textContent).toMatch(/não o que cada pessoa pagou/);
  });

  it("shows an honest gap instead of per-capita cost when the year has no IBGE estimate", () => {
    render(
      <ComoIssoTeAfeta
        data={{
          completeness: "parcial",
          oQueAconteceu: [{ text: "Contrato publicado.", evidence: "fato" }],
          custoPorHabitante: { status: "sem-populacao-do-periodo", ano: 2022, anosDisponiveis: [2021, 2024] },
        }}
      />,
    );
    expect(screen.getByText(/Não dá para calcular para 2022/)).toBeTruthy();
    expect(screen.queryByText(/R\$.*por habitante/)).toBeNull();
  });
});
