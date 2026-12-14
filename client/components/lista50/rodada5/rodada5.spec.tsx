import { fireEvent, render, screen } from "@testing-library/react";
import { describe, expect, it } from "vitest";
import {
  AlertasLocaisFila,
  CoberturaAtualizada,
  ComoTrabalhamosCompleto,
  ExportarFichaLigada,
  MatrizResponsivaUi,
  OrcamentoDesempenhoUi,
  ResumoModeracaoPublico,
} from "./Componentes";

describe("41/42 cobertura e metodologia (cliente)", () => {
  it("cobertura separa produção/local/lacuna e alerta inventário vencido", () => {
    render(
      <CoberturaAtualizada
        atualizadoEm="2026-11-01"
        idadeDias={42}
        vencido
        modulos={[
          { modulo: "Blog", producao: "Nada publicado", codigoLocal: "fila pronta", lacuna: "revisor" },
        ]}
      />,
    );
    expect(screen.getByText(/Código local não é cobertura/)).toBeTruthy();
    expect(screen.getByRole("alert").textContent).toContain("Inventário vencido");
    expect(screen.getByRole("columnheader", { name: /Código local/ })).toBeTruthy();
  });

  it("metodologia não inventa telefone/endereço e aponta Termos", () => {
    const { container } = render(<ComoTrabalhamosCompleto />);
    expect(screen.getByText(/Monitoramento não é acusação/)).toBeTruthy();
    expect(container.textContent).not.toMatch(/\(?\d{2}\)?\s?9\d{4}-\d{4}/);
    expect(screen.getByRole("link", { name: /Termos de uso/ }).getAttribute("href")).toBe("/termos");
  });
});

describe("43–46 moderação, alertas e export (cliente)", () => {
  it("moderação sem fonte é lacuna anunciada, não zero", () => {
    render(<ResumoModeracaoPublico correcoes={null} zeladoria={null} />);
    expect(screen.getByRole("status").textContent).toContain("não é zero");
  });

  it("alerta local marca lido e declara que não há envio externo", () => {
    render(
      <AlertasLocaisFila
        avisos={[
          {
            chave: "a1:c1",
            titulo: "Contrato novo em São Paulo",
            corpo: "Prefeitura: Obra",
            fonteUrl: "https://pncp.gov.br/1",
            status: "pendente-local",
          },
        ]}
      />,
    );
    expect(screen.getByText(/Nenhum e-mail, push ou WhatsApp é enviado/)).toBeTruthy();
    fireEvent.click(screen.getByRole("button", { name: /Marcar como lido/ }));
    expect(screen.getByRole("status").textContent).toContain("Nenhum aviso local pendente");
  });

  it("export só com fonte; sem fonte é lacuna", () => {
    const { rerender } = render(
      <ExportarFichaLigada tipo="politico" id="1" fonteNome={null} />,
    );
    expect(screen.getByRole("status").textContent).toContain("lacuna nomeada");
    rerender(<ExportarFichaLigada tipo="politico" id="1" fonteNome="Câmara" />);
    expect(screen.getByRole("link", { name: "CSV" }).getAttribute("href")).toContain(
      "/exportar/politico/1.csv",
    );
  });
});

describe("47–49 matriz e orçamento (cliente)", () => {
  it("matriz declara limite estático e orçamento fora do teto alerta", () => {
    render(
      <>
        <MatrizResponsivaUi
          linhas={[
            { largura: 320, achados: 0, estado: "sem-achado-estatico" },
            { largura: 1440, achados: 2, estado: "com-achados" },
          ]}
        />
        <OrcamentoDesempenhoUi
          medidoEm="2026-12-13"
          cargaInicialGzipBytes={300_000}
          tetoGzipBytes={250_000}
          dentroDoOrcamento={false}
          excedentes={["carga inicial acima do orçamento"]}
        />
      </>,
    );
    expect(screen.getByText(/não substitui teste com leitor de tela real/)).toBeTruthy();
    expect(screen.getByText(/não verificado visualmente/)).toBeTruthy();
    expect(screen.getByRole("alert").textContent).toContain("travam o build");
  });
});
