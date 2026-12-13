import { render, screen } from "@testing-library/react";
import { describe, expect, it } from "vitest";
import ComoIssoTeAfeta from "@/components/ComoIssoTeAfeta";
import { impactoAjusteFiscal, impactoEc143, impactoPl6155 } from "./ajusteFiscal2026";

describe("impactoAjusteFiscal matcher", () => {
  it("shows the EC 143 ficha for PEC 26/2026 and EC 143 matters", () => {
    expect(impactoAjusteFiscal({ codigoExibivel: "PEC 26/2026" })?.status).toContain("EC 143/2026");
    expect(impactoAjusteFiscal({ ementaOficial: "Altera a Constituição — Emenda Constitucional 143, de 2026" })?.status).toContain("EC 143/2026");
  });

  it("shows the PL 6155 ficha (awaiting sanction) for PL 6155/2026 matters", () => {
    const data = impactoAjusteFiscal({ codigoExibivel: "PL 6155/2026" });
    expect(data?.status).toContain("aguardando sanção");
    expect(JSON.stringify(data)).toContain("1,25%");
    expect(JSON.stringify(data)).toContain("25%");
  });

  it("returns null for unrelated matters", () => {
    expect(impactoAjusteFiscal({ codigoExibivel: "PL 1234/2024", ementaOficial: "Dispõe sobre saúde" })).toBeNull();
  });
});

describe("EC 143 ficha content", () => {
  it("separates fact, inference and hypothesis and names who pays/decided", () => {
    render(<ComoIssoTeAfeta data={impactoEc143()} />);
    expect(screen.getByText("Quem decidiu")).toBeTruthy();
    expect(screen.getByText("Quem pagou")).toBeTruthy();
    expect(screen.getAllByText("Fato com fonte").length).toBeGreaterThan(2);
    expect(screen.getByText("Hipótese, ainda sem comprovação")).toBeTruthy();
    expect(document.body.textContent).toContain("362x121");
    expect(document.body.textContent).toContain("financiar campanhas");
  });

  it("PL 6155 ficha does not claim the bill is in force", () => {
    const text = JSON.stringify(impactoPl6155());
    expect(text).toContain("Até a sanção, nada está em vigor");
    expect(text).not.toContain("em vigor desde");
  });

  it("separates effective dates: Cide/CSLL from 4th month vs IR on new titles from 01/01/2027", () => {
    const text = JSON.stringify(impactoPl6155());
    expect(text).toContain("quarto mês após a publicação");
    expect(text).toContain("títulos novos emitidos a partir de 01/01/2027");
    expect(text).toContain("31/12/2026 preservam a isenção");
    expect(text).toContain("CRI, CRA, LIG");
  });

  it("keeps 2027 estimates as sourced ranges, never a single closed value", () => {
    const text = JSON.stringify(impactoPl6155());
    expect(text).toContain("R$ 10 bilhões");
    expect(text).toContain("R$ 17,5 bilhões");
    expect(text).toContain("R$ 60 bilhões");
    expect(text).toContain("não oficiais");
    expect(text).not.toContain("cerca de R$ 18 bilhões em 2027 — projeção do Executivo");
  });
});
