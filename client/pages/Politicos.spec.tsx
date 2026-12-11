import { fireEvent, render, screen, waitFor } from "@testing-library/react";
import { QueryClient, QueryClientProvider } from "@tanstack/react-query";
import { MemoryRouter } from "react-router-dom";
import { afterEach, expect, it, vi } from "vitest";
import Politicos from "./Politicos";
vi.mock("@/components/Header", () => ({ default: () => null }));
afterEach(() => vi.unstubAllGlobals());
function mount(url: string) { render(<MemoryRouter initialEntries={[url]}><QueryClientProvider client={new QueryClient()}><Politicos /></QueryClientProvider></MemoryRouter>); }
it("preserves the active-office filter when the search returns no matches", async () => {
  const request = vi.fn(async (_url: string) => ({ ok: true, json: async () => ({ items: [], meta: { page: 1, totalPages: 1, total: 0, pageSize: 12 }, facets: { parties: [], states: ["SP"] } }) }));
  vi.stubGlobal("fetch", request);
  mount("/politicos?search=Pessoa&activeOnly=true&state=SP");
  await screen.findByText("Nenhum registro encontrado neste recorte da base.");
  expect(screen.getByLabelText("Cobertura")).toHaveValue("true");
  expect(request).toHaveBeenCalledTimes(1);
  expect(request.mock.calls[0][0]).toContain("activeOnly=true");
  expect(screen.queryByText("Score de confiabilidade")).not.toBeInTheDocument();
});
it("resets pagination on a state change and sends sorting to the API", async () => {
  const request = vi.fn(async (url: string) => ({ ok: true, json: async () => ({ items: [], meta: { page: Number(new URL(url, "http://local").searchParams.get("page")), totalPages: 10, total: 120, pageSize: 12 }, facets: { parties: [], states: ["SP", "AM"] } }) }));
  vi.stubGlobal("fetch", request);
  mount("/politicos?page=5&sort=office");
  await screen.findByRole("option", { name: "SP" }, { timeout: 10_000 });
  fireEvent.change(screen.getByLabelText("Estado"), { target: { value: "AM" } });
  await waitFor(() => expect(request.mock.calls.some(([url]) => { const p = new URL(url, "http://local").searchParams; return p.get("page") === "1" && p.get("state") === "AM" && p.get("sort") === "office"; })).toBe(true), { timeout: 10_000 });
}, 20_000);
