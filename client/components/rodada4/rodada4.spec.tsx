import { fireEvent, render, screen } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { describe, expect, it, vi } from "vitest";
import { buildTimeline } from "@/lib/rodada4-timeline";
import LinhaDoTempoPessoa from "./LinhaDoTempoPessoa";
import CardComoVotou from "./CardComoVotou";
import FormularioCorrecao from "./FormularioCorrecao";
import { SkipLink, TabsAcessiveis } from "./Acessibilidade";

describe("LinhaDoTempoPessoa", () => {
  it("mostra fonte por evento, rotula notícia e filtra por camada", async () => {
    const timeline = buildTimeline([
      { kind: "voto", title: "Votou Sim — PL 1/2025", date: "2025-03-12", source: { name: "Câmara dos Deputados", url: "https://www.camara.leg.br" } },
      { kind: "noticia", title: "Cobertura da votação", date: "2025-03-13", source: { name: "Veículo de exemplo" } },
      { kind: "cargo", title: "Cargo sem data", date: null, source: { name: "TSE" } },
    ]);
    render(<LinhaDoTempoPessoa {...timeline} gaps={["processos"]} />);
    expect(screen.getByText(/Notícia \(camada separada\)/)).toBeTruthy();
    expect(screen.getByRole("link", { name: /Câmara dos Deputados/ })).toBeTruthy();
    expect(screen.getByText("Sem data informada pela fonte")).toBeTruthy();
    expect(screen.getByText(/Ainda sem registros coletados.*processos/)).toBeTruthy();

    await userEvent.click(screen.getByRole("button", { name: "Só fontes oficiais" }));
    expect(screen.queryByText("Cobertura da votação")).toBeNull();
    expect(screen.getByText("Votou Sim — PL 1/2025")).toBeTruthy();
    expect(screen.getByRole("button", { name: "Só fontes oficiais" }).getAttribute("aria-pressed")).toBe("true");
  });
});

describe("CardComoVotou", () => {
  it("pré-visualiza com texto alternativo completo", () => {
    render(
      <CardComoVotou
        input={{
          politicianName: "Maria Exemplo", matterLabel: "PL 1/2025", vote: "Sim",
          voteDate: "2025-03-12", sourceName: "Câmara dos Deputados",
        }}
      />,
    );
    expect(screen.getByRole("img", { name: /Maria Exemplo.*votou "Sim".*Fonte: Câmara/ })).toBeTruthy();
    expect(screen.getByRole("button", { name: "Baixar card (SVG)" })).toBeTruthy();
  });

  it("sem dado completo mostra lacuna, não card inventado", () => {
    render(
      <CardComoVotou
        input={{ politicianName: "Maria Exemplo", matterLabel: "", vote: "", voteDate: "", sourceName: "" }}
      />,
    );
    expect(screen.getByRole("status").textContent).toContain("Não geramos card com voto presumido");
  });
});

describe("FormularioCorrecao", () => {
  it("labels associados, honeypot fora da ordem de tabulação e sucesso diz fila", async () => {
    const onSubmit = vi.fn(async () => ({ ok: true as const, id: "corr-teste" }));
    render(<FormularioCorrecao initialPageUrl="/politicos/exemplo" onSubmit={onSubmit} />);
    expect(screen.getByLabelText(/Link da prova/)).toBeTruthy();
    expect(screen.getByLabelText(/Não preencha/).getAttribute("tabindex")).toBe("-1");

    await userEvent.type(screen.getByLabelText(/Qual informação está incorreta/), "Cargo desatualizado.");
    await userEvent.type(screen.getByLabelText(/Qual seria a informação correta/), "Cargo atual.");
    await userEvent.type(screen.getByLabelText(/Link da prova/), "https://www.tse.jus.br");
    await userEvent.click(screen.getByRole("button", { name: "Enviar para revisão" }));

    expect(onSubmit).toHaveBeenCalledWith(expect.objectContaining({ website: "", evidenceUrl: "https://www.tse.jus.br" }));
    expect(await screen.findByRole("status")).toBeTruthy();
    expect(screen.getByRole("status").textContent).toContain("fila de revisão");
  });

  it("erro do servidor aparece ligado ao campo", async () => {
    const onSubmit = vi.fn(async () => ({
      ok: false as const,
      errors: { evidenceUrl: "Anexe o link público da prova." },
    }));
    render(<FormularioCorrecao onSubmit={onSubmit} />);
    fireEvent.submit(screen.getByRole("form", { name: /Pedido de correção/ }));
    const alert = await screen.findByRole("alert");
    expect(alert.textContent).toContain("link público da prova");
    expect(screen.getByLabelText(/Link da prova/).getAttribute("aria-describedby")).toBe(alert.id);
  });
});

describe("Acessibilidade", () => {
  it("SkipLink aponta para o conteúdo principal", () => {
    render(<SkipLink />);
    expect(screen.getByRole("link", { name: "Pular para o conteúdo principal" }).getAttribute("href")).toBe("#main-content");
  });

  it("abas têm tablist, aria-selected, tabindex itinerante e setas", async () => {
    const onChange = vi.fn();
    render(
      <TabsAcessiveis
        ariaLabel="Seções da ficha"
        tabs={[{ id: "geral", label: "Visão geral" }, { id: "votos", label: "Votações" }]}
        activeId="geral"
        onChange={onChange}
      />,
    );
    const geral = screen.getByRole("tab", { name: "Visão geral" });
    const votos = screen.getByRole("tab", { name: "Votações" });
    expect(geral.getAttribute("aria-selected")).toBe("true");
    expect(geral.getAttribute("tabindex")).toBe("0");
    expect(votos.getAttribute("tabindex")).toBe("-1");
    fireEvent.keyDown(geral, { key: "ArrowRight" });
    expect(onChange).toHaveBeenCalledWith("votos");
  });
});
