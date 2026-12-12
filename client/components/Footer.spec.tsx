import { render, screen } from "@testing-library/react";
import { MemoryRouter } from "react-router-dom";
import { expect, it } from "vitest";
import Footer from "./Footer";

it("rodapé padroniza marca e liga correção, privacidade e termos", () => {
  render(<MemoryRouter><Footer /></MemoryRouter>);
  expect(screen.getByRole("contentinfo")).toHaveTextContent(/TransparênciaBR/);
  expect(screen.getByRole("link", { name: "Correção e contestação" })).toHaveAttribute("href", "/correcao");
  expect(screen.getByRole("link", { name: "Privacidade" })).toHaveAttribute("href", "/privacidade");
  expect(screen.getByRole("link", { name: "Termos de uso" })).toHaveAttribute("href", "/termos");
  expect(screen.getByRole("contentinfo")).toHaveTextContent(/Presunção de inocência/);
  for (const link of screen.getAllByRole("link")) {
    expect(link.className).toContain("min-h-11");
  }
});
