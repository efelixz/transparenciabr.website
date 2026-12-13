/** Segunda rodada check-up UX: busca/nav do topo acessíveis abaixo de
 * 1536px e estados da busca distintos (buscando/vazio/erro). */
import { fireEvent, render, screen } from "@testing-library/react";
import { MemoryRouter } from "react-router-dom";
import { afterEach, describe, expect, it, vi } from "vitest";
import Header from "./Header";

afterEach(() => { vi.unstubAllGlobals(); localStorage.clear(); });

function mount() {
  return render(<MemoryRouter><Header /></MemoryRouter>);
}

describe("Header", () => {
  it("busca visível a partir de md e nav parcial em xl (não só 2xl)", () => {
    const { container } = mount();
    const input = screen.getByLabelText("Buscar no site");
    expect(input.closest("div")?.className).toContain("md:flex");
    const nav = screen.getByRole("navigation", { name: "Navegação principal" });
    expect(nav.className).toContain("xl:flex");
    expect(screen.getByRole("link", { name: "Explorar" }).className).toContain("inline-flex");
    expect(screen.getByRole("link", { name: "Blog" }).className).toContain("2xl:inline-flex");
    expect(container.querySelector("header")).not.toBeNull();
  });

  it("busca sem resultado nomeia o vazio; erro da API é anunciado como indisponível", async () => {
    vi.stubGlobal("fetch", vi.fn(async () => ({ ok: true, json: async () => ({ results: [] }) })));
    mount();
    fireEvent.change(screen.getByLabelText("Buscar no site"), { target: { value: "xyzabc" } });
    expect(await screen.findByText(/Nenhum resultado para/)).toBeInTheDocument();

    vi.stubGlobal("fetch", vi.fn(async () => ({ ok: false, status: 500, json: async () => ({}) })));
    fireEvent.change(screen.getByLabelText("Buscar no site"), { target: { value: "outrotermo" } });
    expect(await screen.findByRole("alert")).toHaveTextContent(/Busca indisponível/);
  });
});
