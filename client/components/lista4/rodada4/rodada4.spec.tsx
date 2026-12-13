import { fireEvent, render, screen } from "@testing-library/react";
import { describe, expect, it } from "vitest";
import { AlertasContrato, ComparacaoCidades, EscalaFonte, ExportarFicha, PaginaOffline } from "./Componentes";
import { avisosLocais, criarAssinaturaLocal, gerarCsvLocal } from "./comum";

const fonte = { nome: "PNCP", url: "https://pncp.gov.br/", coletadoEm: "2026-12-13" };

describe("16 comparação de cidades (cliente)", () => {
  it("mostra lacuna como lacuna, sem vencedora", () => {
    render(
      <ComparacaoCidades
        definicao="despesa em saúde por habitante" unidade="R$/habitante" status="comparavel"
        linhas={[
          { municipio: "São Paulo", uf: "SP", periodo: "2025", valor: 1000, lacuna: null, fonte },
          { municipio: "Rio de Janeiro", uf: "RJ", periodo: "2025", valor: null, lacuna: "sem dado", fonte },
        ]}
      />,
    );
    expect(screen.getByText(/Não há vencedora/)).toBeTruthy();
    expect(screen.getByText(/lacuna, não é zero/)).toBeTruthy();
    expect(screen.queryByText(/cidade vencedora|1º lugar|ranking/i)).toBeNull();
  });
  it("não-comparável é anunciado", () => {
    render(
      <ComparacaoCidades definicao="x" unidade="R$" status="nao-comparavel"
        motivosNaoComparavel={["períodos divergentes (2025 × 2024)"]} linhas={[]} />,
    );
    expect(screen.getByRole("alert").textContent).toContain("Não-comparável");
  });
});

describe("17 alertas locais (cliente)", () => {
  it("opt-in não vem pré-marcado e ativar sem marcar é recusado", () => {
    render(<AlertasContrato ibge="3550308" municipio="São Paulo" contratos={[]} />);
    const caixa = screen.getByRole("checkbox") as HTMLInputElement;
    expect(caixa.checked).toBe(false);
    fireEvent.click(screen.getByRole("button", { name: /Ativar alertas locais/ }));
    expect(screen.getByRole("alert").textContent).toContain("opt-in");
    fireEvent.click(caixa);
    fireEvent.click(screen.getByRole("button", { name: /Ativar alertas locais/ }));
    expect(screen.getByText(/Alertas locais ativos/)).toBeTruthy();
    fireEvent.click(screen.getByRole("button", { name: /Descadastrar/ }));
    expect((screen.getByRole("checkbox") as HTMLInputElement).checked).toBe(false);
  });
  it("canal externo recusado e avisos deduplicados", () => {
    expect(criarAssinaturaLocal({ ibge: "3550308", municipio: "SP", canal: "email", marcouOptIn: true, agoraIso: "2026-12-13T10:00:00Z" }).ok).toBe(false);
    const a = criarAssinaturaLocal({ ibge: "3550308", municipio: "SP", canal: "local", marcouOptIn: true, agoraIso: "2026-12-13T10:00:00Z" });
    if (!a.ok) throw new Error(a.erro);
    const contratos = [
      { contratoId: "c1", ibge: "3550308", titulo: "Contrato 1", fonteUrl: "https://pncp.gov.br/1" },
      { contratoId: "c1", ibge: "3550308", titulo: "Contrato 1", fonteUrl: "https://pncp.gov.br/1" },
    ];
    expect(avisosLocais(a.valor, contratos, [])).toHaveLength(1);
    expect(avisosLocais({ ...a.valor, status: "cancelada" }, contratos, [])).toHaveLength(0);
  });
});

describe("18 exportar ficha (cliente)", () => {
  it("sem fonte, export indisponível; CSV anti-injeção com rodapé", () => {
    render(<ExportarFicha titulo="Ficha" colunas={["A"]} linhas={[["=1+1"]]} fonte={null} />);
    expect(screen.getByRole("alert").textContent).toContain("fonte oficial");
    const csv = gerarCsvLocal({ titulo: "Ficha", colunas: ["A"], linhas: [["=1+1"]], fonte });
    expect(csv).toContain("'=1+1");
    expect(csv).toContain("Data de coleta: 2026-12-13");
    expect(() => gerarCsvLocal({ titulo: "F", colunas: ["A"], linhas: [], fonte: { nome: "x", url: "https://exemplo.com/", coletadoEm: "2026-12-13" } })).toThrow();
    expect(() => gerarCsvLocal({ titulo: "F", colunas: ["cpf"], linhas: [["123"]], fonte })).toThrow(/sensível/);
    expect(gerarCsvLocal({ titulo: "F", colunas: ["obs"], linhas: [["doc 123.456.789-09"]], fonte })).not.toContain("123.456.789-09");
  });
});

describe("19/20 escala de fonte e offline honesto", () => {
  it("escala de fonte com aria-pressed", () => {
    render(<EscalaFonte />);
    const botao = screen.getByRole("button", { name: "Texto 150%" });
    fireEvent.click(botao);
    expect(botao.getAttribute("aria-pressed")).toBe("true");
    expect(document.documentElement.style.fontSize).toBe("150%");
    document.documentElement.style.fontSize = "";
  });
  it("offline não mostra dado velho como atual", () => {
    render(<PaginaOffline />);
    expect(screen.getByText(/não mostramos número velho/)).toBeTruthy();
    expect(screen.getByRole("main")).toBeTruthy();
  });
});
