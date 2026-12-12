import { render, screen, fireEvent, waitFor } from "@testing-library/react";
import { afterEach, expect, it, vi } from "vitest";
import { MemoryRouter } from "react-router-dom";
import { QueryClient, QueryClientProvider } from "@tanstack/react-query";
import RadarRegional from "./RadarRegional";
vi.mock("@/components/Header", () => ({ default: () => null }));
afterEach(() => vi.unstubAllGlobals());
it("keeps territorial links consistent and does not reuse the previous state's municipality", async () => {
  const request = vi.fn(async (url: string) => {
    const data = url.includes("/agregados/6579/") ? [{ id: "9324", resultados: [{ series: [{ localidade: { id: "3550308", nome: "São Paulo (SP)" }, serie: { "2024": "1100000" } }] }] }]
      : url.includes("/municipios") ? [{ id: 3550308, nome: url.includes("/SP/") ? "São Paulo" : "Manaus" }]
      : url.includes("/estados?") ? [{ id: 35, sigla: "SP", nome: "São Paulo" }, { id: 13, sigla: "AM", nome: "Amazonas" }]
      : url.includes("/api/local/combustivel") ? { status: "sem-dados", municipio: null, produto: "GASOLINA", unidade: null, serie: [], comparacao: null, cobertura: { semanaMaisRecente: null, municipiosNaSemanaMaisRecente: 0, coletadoEm: null }, decomposicao: { status: "indisponivel", motivo: "sem coleta" }, limitacoes: [], fonte: { nome: "ANP", pagina: "https://www.gov.br/anp" } }
      : url.includes("/api/local/transporte") ? { estado: "sem-dado", uf: "SP", municipioNome: "São Paulo", codigoIbge: "3550308", orgaoGestor: null, tarifa: null, subsidio: null, passageiros: null, subsidioPorPassageiro: { status: "sem-subsidio" }, concessionariasQuantidade: null, concessionarias: [], custoReferencia: null, lacunas: [] }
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

it("opens on the São Paulo/SP pilot without URL params and shows official IBGE population, with honest gaps for fuel and transport", async () => {
  const request = vi.fn(async (url: string) => {
    const data = url.includes("/agregados/6579/") ? [{ id: "9324", resultados: [{ series: [{ localidade: { id: "3550308", nome: "São Paulo (SP)" }, serie: { "2024": "1100000" } }] }] }]
      : url.includes("/municipios") ? [{ id: 3550308, nome: "São Paulo" }, { id: 3509502, nome: "Campinas" }]
      : url.includes("/estados?") ? [{ id: 35, sigla: "SP", nome: "São Paulo" }]
      : url.includes("/api/local/combustivel") ? { status: "sem-dados", municipio: null, produto: "GASOLINA", unidade: null, serie: [], comparacao: null, cobertura: { semanaMaisRecente: null, municipiosNaSemanaMaisRecente: 0, coletadoEm: null }, decomposicao: { status: "indisponivel", motivo: "sem coleta" }, limitacoes: [], fonte: { nome: "ANP", pagina: "https://www.gov.br/anp" } }
      : url.includes("/api/local/transporte") ? { estado: "sem-dado", uf: "SP", municipioNome: "São Paulo", codigoIbge: "3550308", orgaoGestor: null, tarifa: null, subsidio: null, passageiros: null, subsidioPorPassageiro: { status: "sem-subsidio" }, concessionariasQuantidade: null, concessionarias: [], custoReferencia: null, lacunas: [] }
      : url.includes("cargos-em-exercicio") ? { items: [{ slug: "a", officeCode: "1", officeTitle: "Prefeito", partido: "XX", nome: "Pessoa Teste", state: "SP", jurisdictionName: "São Paulo" }] }
      : { items: [], pagination: { total: 0 }, coverage: { start: null, end: null, collected: null }, summary: { withValue: 0, withoutValue: 0, totalValue: "0" } };
    return { ok: true, json: async () => data };
  });
  vi.stubGlobal("fetch", request);
  render(<MemoryRouter initialEntries={["/radar-regional"]}><QueryClientProvider client={new QueryClient()}><RadarRegional /></QueryClientProvider></MemoryRouter>);
  expect(screen.getByLabelText("Estado")).toHaveValue("SP");
  await waitFor(() => expect(screen.getByLabelText("Município")).toHaveValue("São Paulo"));
  await screen.findByText("1.100.000");
  expect(screen.getByText(/Estimativa do IBGE para 2024/)).toBeTruthy();
  expect(screen.getByText(/preço de combustível coletado pela ANP no município/)).toBeTruthy();
  expect(await screen.findByText(/Ainda não há dados validados de transporte público/)).toBeTruthy();
  await screen.findByText("Pessoa Teste");
  expect(screen.getByText(/vínculo explícito a São Paulo/)).toBeTruthy();
  expect(request.mock.calls.some(([url]) => url.includes("/api/contratos") && url.includes("city=S%C3%A3o+Paulo"))).toBe(true);
});
