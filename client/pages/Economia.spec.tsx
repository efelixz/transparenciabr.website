import { render, screen, fireEvent, within } from "@testing-library/react";
import { MemoryRouter } from "react-router-dom";
import { QueryClient, QueryClientProvider } from "@tanstack/react-query";
import { afterEach, expect, it, vi } from "vitest";
import Economia from "./Economia";
vi.mock("@/components/Header", () => ({ default: () => null }));
vi.mock("recharts", () => ({
  ResponsiveContainer: ({ children }: any) => <div>{children}</div>,
  LineChart: ({ children }: any) => <div>{children}</div>,
  Line: () => null,
  Tooltip: () => null,
  XAxis: () => null,
  YAxis: () => null,
  CartesianGrid: () => null,
}));
afterEach(() => vi.unstubAllGlobals());
const fixture = {
  series: [
    {
      id: "ipca12",
      label: "Inflação · IPCA em 12 meses",
      shortLabel: "IPCA · 12 meses",
      unit: "percent",
      frequency: "monthly",
      points: [
        { period: "202609", label: "set. de 2026", value: 4.58 },
        { period: "202610", label: "out. de 2026", value: 4.63 },
      ],
      source: {
        name: "IBGE",
        url: "https://www.ibge.gov.br",
        method: "Variação acumulada em doze meses.",
      },
      description: "Cesta média no período.",
      impact: "Efeito na renda.",
      limits: "Não é uma previsão.",
      comparison: "Acumulados em doze meses consecutivos.",
      collectedAt: "2026-11-19T12:00:00Z",
      checkedAt: "2026-11-19T12:00:00Z",
      isStale: false,
      lastError: null,
    },
  ],
  report: null,
  refreshing: false,
  reportInputsChanged: false,
};
function mount() {
  render(
    <MemoryRouter>
      <QueryClientProvider client={new QueryClient()}>
        <Economia />
      </QueryClientProvider>
    </MemoryRouter>,
  );
}
it("opens dated indicator details and returns to the dashboard without derived demo cards", async () => {
  vi.stubGlobal(
    "fetch",
    vi.fn().mockResolvedValue({ ok: true, json: async () => fixture }),
  );
  mount();
  fireEvent.click(
    await screen.findByRole(
      "button",
      { name: "Ver detalhes de IPCA · 12 meses" },
      // Suíte completa roda em paralelo e satura CPU: timeout maior evita
      // flake sem mascarar ausência real do botão.
      { timeout: 10_000 },
    ),
  );
  const modal = screen.getByRole("dialog");
  expect(within(modal).getAllByText("out. de 2026").length).toBeGreaterThan(0);
  expect(within(modal).getByText("Não é uma previsão.")).toBeInTheDocument();
  fireEvent.click(within(modal).getByText("Ver valores e períodos em tabela"));
  expect(within(modal).getByRole("table")).toBeInTheDocument();
  // safeHref normaliza a URL da fonte (fixture sem barra final) via
  // new URL(...).toString(): href renderizado ganha a barra da raiz.
  expect(within(modal).getByRole("link", { name: "IBGE" })).toHaveAttribute(
    "href",
    "https://www.ibge.gov.br/",
  );
  fireEvent.click(within(modal).getByRole("button", { name: "Fechar" }));
  expect(screen.queryByRole("dialog")).not.toBeInTheDocument();
  expect(screen.queryByText("Juro real estimado")).not.toBeInTheDocument();
});
it("shows source failure instead of inventing economic readings", async () => {
  vi.stubGlobal("fetch", vi.fn().mockResolvedValue({ ok: false }));
  mount();
  expect(await screen.findByRole("alert")).toHaveTextContent(
    "A consulta está indisponível",
  );
  expect(screen.queryByText("4,63%")).not.toBeInTheDocument();
});
