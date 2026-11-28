import { render, screen, fireEvent, waitFor } from "@testing-library/react";
import { afterEach, expect, it, vi } from "vitest";
import { MemoryRouter } from "react-router-dom";
import { QueryClient, QueryClientProvider } from "@tanstack/react-query";
import RadarRegional from "./RadarRegional";
vi.mock("@/components/Header", () => ({ default: () => null }));
afterEach(() => vi.unstubAllGlobals());
it("keeps territorial links consistent and does not reuse the previous state's municipality", async () => {
  const request = vi.fn(async (url: string) => {
    const data = url.includes("/municipios") ? [{ id: 3550308, nome: url.includes("/SP/") ? "São Paulo" : "Manaus" }]
      : url.includes("/estados?") ? [{ id: 35, sigla: "SP", nome: "São Paulo" }, { id: 13, sigla: "AM", nome: "Amazonas" }]
      : url.includes("cargos-em-exercicio") ? { items: [] }
      : { items: [], pagination: { total: 0 }, coverage: { start: "2026-11-19", end: "2026-11-19", collected: "2026-11-19" } };
    return { ok: true, json: async () => data };
  });
  vi.stubGlobal("fetch", request);
  render(<MemoryRouter initialEntries={["/radar-regional?state=SP&city=São%20Paulo"]}><QueryClientProvider client={new QueryClient()}><RadarRegional /></QueryClientProvider></MemoryRouter>);
  const link = screen.getByRole("link", { name: "Ver contratos do recorte" });
  expect(link).toHaveAttribute("href", "/contratos?state=SP&city=S%C3%A3o+Paulo");
  await screen.findByRole("option", { name: "Amazonas · AM" });
  fireEvent.change(screen.getByLabelText("Estado"), { target: { value: "AM" } });
  await waitFor(() => expect(link).toHaveAttribute("href", "/contratos?state=AM"));
  expect(screen.getByLabelText("Município")).toHaveValue("");
  await screen.findByText(/Nenhum contrato encontrado na cobertura importada/);
  expect(screen.queryByText("82")).not.toBeInTheDocument();
  expect(request.mock.calls.some(([url]) => url.includes("state=AM") && !url.includes("city="))).toBe(true);
});
