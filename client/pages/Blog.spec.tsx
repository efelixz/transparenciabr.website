import { render, screen } from "@testing-library/react";
import { MemoryRouter } from "react-router-dom";
import { afterEach, expect, it, vi } from "vitest";
import Blog from "./Blog";

vi.mock("@/components/Header", () => ({ default: () => null }));
afterEach(() => vi.unstubAllGlobals());

it("estado vazio honesto: sem revisão editorial, nada publicado", async () => {
  vi.stubGlobal(
    "fetch",
    vi.fn(async () => ({ ok: true, json: async () => ({ posts: [], categories: [] }) })),
  );
  render(
    <MemoryRouter>
      <Blog />
    </MemoryRouter>,
  );
  expect(await screen.findByText("Nenhum post publicado ainda")).toBeInTheDocument();
  expect(screen.getByText(/Sem revisor, nada publica/)).toBeInTheDocument();
});

it("lista post publicado com resumo automático rotulado e fonte", async () => {
  vi.stubGlobal(
    "fetch",
    vi.fn(async () => ({
      ok: true,
      json: async () => ({
        posts: [
          {
            slug: "exemplo-abc",
            title: "Política em pauta: Câmara aprova projeto",
            category: "politica",
            summary: "O plenário aprovou o texto.",
            publishedAt: "2026-12-13T13:00:00.000Z",
            sources: [
              {
                sourceId: "agencia-brasil",
                sourceName: "Agência Brasil (EBC)",
                kind: "oficial",
                url: "https://agenciabrasil.ebc.com.br/exemplo",
                publishedAt: null,
                collectedAt: "2026-12-13T12:00:00.000Z",
              },
            ],
          },
        ],
        categories: [],
      }),
    })),
  );
  render(
    <MemoryRouter>
      <Blog />
    </MemoryRouter>,
  );
  expect(await screen.findByText(/Resumo automático:/)).toBeInTheDocument();
  expect(screen.getByText(/Fonte: Agência Brasil \(EBC\) \(oficial\)/)).toBeInTheDocument();
});
