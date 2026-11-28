import { fireEvent, render, screen, within } from "@testing-library/react";
import { MemoryRouter } from "react-router-dom";
import { afterEach, expect, it, vi } from "vitest";
import { SCANDALS_FALLBACK } from "../../server/data/scandalsFallback";
import ScandalHomeExplorer from "./ScandalHomeExplorer";

afterEach(() => vi.unstubAllGlobals());

it("renders cases when an entity has no evidence level", async () => {
  const item = SCANDALS_FALLBACK[0];
  vi.stubGlobal("fetch", vi.fn().mockResolvedValue({
    json: async () => [{
      ...item,
      envolvidos: [{ nome: "Pessoa citada", tipo: "pessoa", papel: "Citado" }],
    }],
  }));

  render(<MemoryRouter><ScandalHomeExplorer /></MemoryRouter>);

  expect((await screen.findAllByText(item.titulo)).length).toBeGreaterThan(0);
});

it("shows missing coverage and counts repeated source links only once", async () => {
  const item = SCANDALS_FALLBACK[0];
  const publication = { ...item.documentos[0], linkOrigem: "https://www.gov.br/pf/publicacao", url: undefined };
  vi.stubGlobal("fetch", vi.fn().mockResolvedValue({
    json: async () => [{ ...item, envolvidos: [], documentos: [publication, publication] }],
  }));

  render(<MemoryRouter><ScandalHomeExplorer /></MemoryRouter>);

  await screen.findAllByText(item.titulo);
  expect(screen.getByText("Não consolidado")).toBeInTheDocument();
  expect(screen.getByText("Não consolidados")).toBeInTheDocument();
  expect(screen.getByText("Fontes referenciadas").parentElement).toHaveTextContent("1");
  expect(screen.queryByText("Soma estimada dos casos listados")).not.toBeInTheDocument();
});


it("paginates results and returns to the first page when searching", async () => {
  const records = Array.from({ length: 8 }, (_, i) => ({ ...SCANDALS_FALLBACK[0], id: `registro-${i}`, titulo: i === 7 ? "Registro exclusivo" : `Registro número ${i}`, envolvidos: [] }));
  vi.stubGlobal("fetch", vi.fn().mockResolvedValue({ json: async () => records }));
  render(<MemoryRouter><ScandalHomeExplorer /></MemoryRouter>);
  await screen.findByRole("navigation", { name: "Paginação dos resultados" });
  const results = within(screen.getByLabelText("Resultados da busca"));
  expect(results.getAllByRole("heading", { level: 3 })).toHaveLength(6);
  fireEvent.click(screen.getByRole("button", { name: "Próxima" }));
  expect(results.getAllByRole("heading", { level: 3 })).toHaveLength(2);
  fireEvent.change(screen.getByLabelText("Buscar dossiês"), { target: { value: "exclusivo" } });
  expect(results.getAllByRole("heading", { level: 3 })).toHaveLength(1);
  expect(screen.getByRole("button", { name: "Anterior" })).toBeDisabled();
  expect(screen.getByRole("button", { name: "Próxima" })).toBeDisabled();
  expect(results.getByRole("link", { name: /Abrir rede/ })).toHaveAttribute("href", "/escandalos/registro-7?aba=graph");
});
