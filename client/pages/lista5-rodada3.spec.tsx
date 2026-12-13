import { render, screen } from "@testing-library/react";
import { MemoryRouter } from "react-router-dom";
import { describe, expect, it, vi } from "vitest";
import ComoTrabalhamos from "./ComoTrabalhamos";
import Cobertura from "./Cobertura";
import { MODULOS_COBERTURA } from "@shared/cobertura";
import { COMO_TRABALHAMOS_FAQ } from "@shared/seo";

vi.mock("@/components/Header", () => ({ default: () => null }));

describe("página como trabalhamos (item 14)", () => {
  it("explica fontes, gate editorial, correções e nomeia a lacuna de contato sem inventar canal", () => {
    const { container } = render(
      <MemoryRouter>
        <ComoTrabalhamos />
      </MemoryRouter>,
    );
    expect(screen.getByRole("heading", { name: "Como trabalhamos" })).toBeInTheDocument();
    expect(screen.getAllByText(/Monitoramento não é acusação/).length).toBeGreaterThan(0);
    expect(screen.getAllByText(/Sem revisor, nada publica/).length).toBeGreaterThan(0);
    expect(screen.getByText(/Lacuna nomeada: não publicamos telefone/)).toBeInTheDocument();
    // Nenhum e-mail/telefone inventado na página: contato é via Termos/Privacidade.
    expect(container.textContent).not.toMatch(/[\w.]+@[\w.]+/);
    expect(screen.getByRole("link", { name: /Termos de uso/ })).toHaveAttribute("href", "/termos");
    expect(screen.getByRole("link", { name: /correção e contestação/i })).toHaveAttribute("href", "/correcao");
    // FAQ visível é a mesma que alimenta o schema FAQPage.
    for (const item of COMO_TRABALHAMOS_FAQ) {
      expect(screen.getByRole("heading", { name: item.pergunta })).toBeInTheDocument();
    }
  });
});

describe("página de cobertura (item 15)", () => {
  it("lista todos os módulos do inventário com os três estados e a data", () => {
    render(
      <MemoryRouter>
        <Cobertura />
      </MemoryRouter>,
    );
    expect(screen.getByRole("heading", { name: "Status de cobertura" })).toBeInTheDocument();
    expect(screen.getByText(/Código local não é cobertura/)).toBeInTheDocument();
    expect(screen.getAllByText(/12\/12\/2026/).length).toBeGreaterThan(0);
    for (const item of MODULOS_COBERTURA) {
      expect(screen.getByRole("heading", { name: item.modulo })).toBeInTheDocument();
    }
    expect(screen.getAllByText("Lacuna")).toHaveLength(MODULOS_COBERTURA.length);
  });
});
