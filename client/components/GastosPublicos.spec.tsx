import { fireEvent, render, screen, waitFor, within } from "@testing-library/react";
import { afterEach, describe, expect, it, vi } from "vitest";
import type { PublicSpendingProfile } from "@shared/public-spending";
import GastosPublicos from "./GastosPublicos";

function text(): string {
  return (document.body.textContent ?? "").replace(/ /g, " ");
}

const profile: PublicSpendingProfile = {
  slug: "pessoa-teste",
  personName: "Pessoa Teste",
  roleNote: "Primeira-dama: função institucional não eletiva, sem remuneração própria do cargo.",
  records: [
    {
      category: "remuneracao",
      isStructure: false,
      amountCents: 1_000_000, // R$ 10.000,00
      period: "2025-01",
      payerOrganization: "Câmara dos Deputados",
      description: "Subsídio mensal publicado na folha oficial.",
      sourceName: "Câmara · Portal da Transparência",
      sourceUrl: "https://www.camara.leg.br/transparencia",
      collectedAt: "2026-12-01",
      limitation: "Valor bruto; descontos não constam nesta fonte.",
      recordCount: 1,
    },
    {
      category: "cota_parlamentar",
      isStructure: false,
      amountCents: 2_000_000, // R$ 20.000,00
      period: "2025-01",
      payerOrganization: "Câmara dos Deputados",
      description: "CEAP reembolsada no período.",
      sourceName: "Câmara · CEAP dados abertos",
      sourceUrl: "https://dadosabertos.camara.leg.br",
      collectedAt: "2026-12-01",
      limitation: null,
      recordCount: 12,
    },
    {
      category: "estrutura_gabinete",
      isStructure: true,
      amountCents: 3_000_000, // R$ 30.000,00
      period: "2025",
      payerOrganization: "Presidência da República",
      description: "Equipe e estrutura de apoio do órgão.",
      sourceName: "Portal da Transparência · servidores",
      sourceUrl: "https://portaldatransparencia.gov.br",
      collectedAt: "2026-12-02",
      limitation: "Inclui servidores cedidos de outros órgãos.",
      recordCount: 8,
    },
  ],
  gaps: [
    {
      category: "cartao_corporativo",
      reason: "sigilo",
      description: "Parte das despesas do cartão está sob sigilo na fonte.",
      sourceName: "Portal da Transparência · CPGF",
      sourceUrl: "https://portaldatransparencia.gov.br/cpgf",
      sealedAmountCents: 500_000, // R$ 5.000,00
      sealedRecordCount: 3,
      period: "2025-02",
    },
    {
      category: "diarias_viagens",
      reason: "aguardando_importacao",
      description: "Diárias ainda não importadas para este perfil.",
      sourceName: null,
      sourceUrl: null,
      sealedAmountCents: null,
      sealedRecordCount: null,
      period: null,
    },
  ],
  press: [
    {
      title: "Matéria antiga sobre custo alegado de viagem",
      summary: "Resumo da matéria antiga.",
      publisher: "Veículo A",
      url: "https://veiculo-a.example/materia-antiga",
      publishedAt: "2025-03-10",
      claimType: "custo_alegado",
      allegedAmountCents: 4_000_000, // R$ 40.000,00 alegados
      allegedPeriod: "2025",
      allegedCoverage: "viagens oficiais do ano",
      proceduralStatus: null,
      responseNote: "A assessoria disse que os valores seguem a tabela oficial.",
      originKey: "origem-a",
      republicationCount: 2,
      divergenceNote: "O valor alegado diverge do registro oficial de diárias do mesmo período.",
    },
    {
      title: "Matéria recente sobre investigação noticiada",
      summary: null,
      publisher: "Veículo B",
      url: "https://veiculo-b.example/investigacao",
      publishedAt: "2026-11-20",
      claimType: "investigacao",
      allegedAmountCents: 5_000_000, // R$ 50.000,00 alegados
      allegedPeriod: null,
      allegedCoverage: null,
      proceduralStatus: "Inquérito em andamento, sem denúncia apresentada.",
      responseNote: null,
      originKey: "origem-b",
      republicationCount: 0,
      divergenceNote: null,
    },
    {
      title: "Matéria sobre processo noticiado",
      summary: null,
      publisher: "Veículo C",
      url: "https://veiculo-c.example/processo",
      publishedAt: "2026-06-15",
      claimType: "processo",
      allegedAmountCents: null,
      allegedPeriod: null,
      allegedCoverage: null,
      proceduralStatus: "Processo em tramitação, sem decisão final.",
      responseNote: null,
      originKey: "origem-c",
      republicationCount: 1,
      divergenceNote: null,
    },
  ],
  pressIndependentOrigins: 3,
  collectedAt: "2026-12-02",
  methodologyNote: "Valores oficiais vêm das fontes primárias citadas em cada registro.",
};

afterEach(() => {
  vi.unstubAllGlobals();
});

describe("GastosPublicos — camada oficial", () => {
  it("separa categorias em cards, sem nenhum total somado", () => {
    render(<GastosPublicos slug={profile.slug} profile={profile} />);
    expect(screen.getByRole("heading", { name: "Quanto custou ao dinheiro público" })).toBeTruthy();
    for (const label of [
      "Remuneração / subsídio oficial",
      "Cota parlamentar (CEAP/CEAPS ou equivalente)",
      "Estrutura do órgão/gabinete (não é gasto pessoal)",
      "Cartão corporativo (CPGF)",
      "Diárias e viagens oficiais",
    ]) {
      expect(screen.getByRole("region", { name: label })).toBeTruthy();
    }
    const body = text();
    expect(body).toContain("R$ 10.000,00");
    expect(body).toContain("R$ 20.000,00");
    expect(body).toContain("R$ 30.000,00");
    // Nenhuma soma entre categorias (10k+20k+30k=60k; 10k+20k=30k já é a estrutura,
    // então o total proibido é o de 60k e qualquer rótulo de total).
    expect(body).not.toContain("R$ 60.000,00");
    expect(body.toLowerCase()).not.toMatch(/total (geral|somado|do período|custou)/);
    expect(body).toContain("Nenhuma soma entre categorias");
  });

  it("rotula estrutura como não gasto pessoal e exibe roleNote", () => {
    render(<GastosPublicos slug={profile.slug} profile={profile} />);
    const estrutura = screen.getByRole("region", {
      name: "Estrutura do órgão/gabinete (não é gasto pessoal)",
    });
    expect(within(estrutura).getAllByText(/não é gasto pessoal/).length).toBeGreaterThan(0);
    expect(text()).toContain("Primeira-dama: função institucional não eletiva");
  });

  it("exibe período, órgão pagador, fonte com link, coleta e limitação de cada valor", () => {
    render(<GastosPublicos slug={profile.slug} profile={profile} />);
    const body = text();
    expect(body).toContain("janeiro de 2025");
    expect(body).toContain("Órgão pagador: Câmara dos Deputados");
    expect(body).toContain("coletado em 01/12/2026");
    expect(body).toContain("Limitação: Valor bruto; descontos não constam nesta fonte.");
    expect(body).toContain("Metodologia");
    expect(body).toContain("Valores oficiais vêm das fontes primárias citadas");
    const link = screen.getByRole("link", { name: "Câmara · Portal da Transparência" });
    expect(link.getAttribute("href")).toBe("https://www.camara.leg.br/transparencia");
  });

  it("mostra sigilo como lacuna, com o agregado selado da fonte e sem detalhe inventado", () => {
    render(<GastosPublicos slug={profile.slug} profile={profile} />);
    const cartao = screen.getByRole("region", { name: "Cartão corporativo (CPGF)" });
    const cardText = (cartao.textContent ?? "").replace(/ /g, " ");
    expect(cardText).toContain("Lacuna · Sob sigilo");
    expect(cardText).toContain("Valor agregado sob sigilo publicado pela própria fonte: R$ 5.000,00");
    expect(cardText).toContain("3 registros sigilosos");
    expect(cardText).toContain("O detalhe não é público");
    expect(text()).toContain("Lacuna · Aguardando importação");
  });

  it("não exibe valor oficial sem fonte primária verificável", () => {
    const semFonte: PublicSpendingProfile = {
      ...profile,
      records: [
        {
          ...profile.records[0],
          amountCents: 7_777_700, // R$ 77.777,00 — não pode aparecer
          sourceName: "",
          sourceUrl: "",
        },
      ],
      gaps: [],
      press: [],
      pressIndependentOrigins: 0,
    };
    render(<GastosPublicos slug={semFonte.slug} profile={semFonte} />);
    expect(text()).not.toContain("R$ 77.777,00");
    expect(text()).toContain("sem fonte primária oficial verificável: o valor não é exibido");
  });
});

describe("GastosPublicos — camada de imprensa", () => {
  it("vem depois do oficial, com selo de não oficial e sem somar valores alegados", () => {
    render(<GastosPublicos slug={profile.slug} profile={profile} />);
    const oficial = screen.getByRole("heading", { name: "Quanto custou ao dinheiro público" });
    const imprensa = screen.getByRole("heading", { name: "O que a imprensa noticiou" });
    expect(oficial.compareDocumentPosition(imprensa) & Node.DOCUMENT_POSITION_FOLLOWING).toBeTruthy();

    const body = text();
    expect(body).toContain("Fonte não oficial — alegação, não fato confirmado");
    expect(body).toContain("Valor alegado na matéria (não confirmado): R$ 40.000,00");
    expect(body).toContain("período alegado: 2025");
    expect(body).toContain("cobertura alegada: viagens oficiais do ano");
    expect(body).toContain("período alegado: não informado na matéria");
    // 40k + 50k alegados nunca viram 90k; alegado + oficial também não.
    expect(body).not.toContain("R$ 90.000,00");
    expect(body).toContain("presunção de inocência");
    expect(body).toContain("Origens independentes nesta camada: 3");
    expect(body).toContain("2 republicações registradas desta origem");
    expect(body).toContain("Status processual noticiado: Inquérito em andamento");
    expect(body).toContain("Contraditório / posição do citado:");
    expect(body).toContain("Divergência: O valor alegado diverge do registro oficial");
    const manchete = screen.getByRole("link", {
      name: "Matéria antiga sobre custo alegado de viagem",
    });
    expect(manchete.getAttribute("href")).toBe("https://veiculo-a.example/materia-antiga");
    expect(body).toContain("Veículo A · 10/03/2025");
  });

  it("filtra por tipo e ordena por data (recentes primeiro por padrão)", () => {
    render(<GastosPublicos slug={profile.slug} profile={profile} />);
    const titles = () =>
      screen
        .getAllByRole("link")
        .map((link) => link.textContent)
        .filter((label) => label?.startsWith("Matéria"));
    // Mais recente (2026-11) antes da de 2026-06 e da de 2025-03.
    expect(titles()).toEqual([
      "Matéria recente sobre investigação noticiada",
      "Matéria sobre processo noticiado",
      "Matéria antiga sobre custo alegado de viagem",
    ]);

    fireEvent.click(screen.getByRole("button", { name: /Investigação \(1\)/ }));
    expect(titles()).toEqual(["Matéria recente sobre investigação noticiada"]);
    expect(text()).not.toContain("Matéria antiga sobre custo alegado");

    fireEvent.click(screen.getByRole("button", { name: /Processo \(1\)/ }));
    expect(titles()).toEqual(["Matéria sobre processo noticiado"]);

    fireEvent.click(screen.getByRole("button", { name: /Custo alegado \(1\)/ }));
    expect(titles()).toEqual(["Matéria antiga sobre custo alegado de viagem"]);

    fireEvent.click(screen.getByRole("button", { name: /Todos \(3\)/ }));
    fireEvent.change(screen.getByLabelText("Ordenar notícias por data"), {
      target: { value: "antigas" },
    });
    expect(titles()).toEqual([
      "Matéria antiga sobre custo alegado de viagem",
      "Matéria sobre processo noticiado",
      "Matéria recente sobre investigação noticiada",
    ]);
  });
});

describe("GastosPublicos — endpoint ausente/erro", () => {
  it("mostra estado honesto sem inventar valor quando o endpoint falha", async () => {
    vi.stubGlobal(
      "fetch",
      vi.fn(async () => ({ ok: false, status: 404, json: async () => ({}) })),
    );
    render(<GastosPublicos slug="pessoa-teste" />);
    await waitFor(() => expect(screen.getByRole("alert")).toBeTruthy());
    const body = text();
    expect(body).toContain("nenhum valor é exibido — isso não significa custo zero");
    expect(body).toContain("Fonte não oficial — alegação, não fato confirmado");
    expect(body).not.toMatch(/R\$ [\d.]+,\d{2}/);
    expect(vi.mocked(fetch)).toHaveBeenCalledWith(
      "/api/politicos/pessoa-teste/gastos-publicos",
      expect.anything(),
    );
  });
});
