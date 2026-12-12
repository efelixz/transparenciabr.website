import { render, screen } from "@testing-library/react";
import { describe, expect, it } from "vitest";
import { MunicipioView } from "./Municipio";
import { custoDoFato, prepararMunicipio } from "./municipioModelo";
import type { PopulacaoMunicipal } from "@/lib/localidade";

// FIXTURES FICTÍCIAS: município, pessoas e valores abaixo não são reais.
const localidade = { uf: "SP", municipioNome: "Município Fictício", municipioIbgeId: 3500000 };
const fonteOficial = { nome: "Fonte oficial fictícia", url: "https://example.gov.br/ficticio", tipo: "oficial" as const };
const populacao: PopulacaoMunicipal = {
  municipioIbgeId: 3500000,
  municipioNome: "Município Fictício (SP)",
  porAno: { 2024: 100000 },
  fonte: { nome: "IBGE fictício de teste", url: "https://example.gov.br/ibge" },
};

describe("item 9 — município: regra do ano e lacunas por campo", () => {
  it("custo por habitante só no mesmo ano da população IBGE", () => {
    expect(custoDoFato({ valor: 1000000, ano: 2024 }, populacao).status).toBe("ok");
    const outroAno = custoDoFato({ valor: 1000000, ano: 2025 }, populacao);
    expect(outroAno.status).toBe("sem-populacao-do-periodo");
    expect(custoDoFato({ valor: null, ano: 2024 }, populacao).status).toBe("sem-valor");
    expect(custoDoFato({ valor: 1000000, ano: 2024 }, null).status).toBe("sem-municipio-identificado");
  });

  it("sem dados ligados, página mostra lacunas e nenhum nome inventado", () => {
    render(<MunicipioView dados={{ localidade }} />);
    expect(screen.getByRole("heading", { name: /Município Fictício · SP/ })).toBeTruthy();
    expect(screen.getByText(/Sem registro de prefeito com fonte oficial/)).toBeTruthy();
    expect(screen.getByText(/Sem registros de vereadores com fonte oficial/)).toBeTruthy();
    expect(screen.getByText(/O que falta nesta página/)).toBeTruthy();
  });

  it("prefeito com fonte aparece; contrato de outro ano não ganha custo por habitante", () => {
    render(
      <MunicipioView
        dados={{
          localidade,
          prefeito: { nome: "Prefeita Fictícia", cargo: "prefeito", partido: "PF", situacao: "eleita (exercício não confirmado)", fonte: fonteOficial },
          contratos: [
            { id: "c1", orgao: "Órgão fictício", fornecedor: "Empresa fictícia", valor: 1000000, anoPublicacao: 2024, fonte: fonteOficial },
            { id: "c2", orgao: "Órgão fictício", valor: 500000, anoPublicacao: 2025, fonte: fonteOficial },
            { id: "c3", orgao: "Órgão fictício", valor: null, anoPublicacao: 2024, fonte: fonteOficial },
          ],
          populacao,
        }}
      />,
    );
    expect(screen.getByText(/Prefeita Fictícia/)).toBeTruthy();
    expect(document.body.textContent).toMatch(/Custo por habitante/);
    expect(document.body.textContent).toMatch(/Não usamos ano vizinho/);
    expect(document.body.textContent).toMatch(/Valor não publicado na fonte \(não é zero\)/);
  });

  it("prepararMunicipio omite cargo sem fonte e registra a lacuna", () => {
    const preparado = prepararMunicipio({
      localidade,
      prefeito: { nome: "Sem Fonte", cargo: "prefeito", fonte: { ...fonteOficial, url: "" } },
    });
    expect(preparado.prefeito).toBeNull();
    expect(preparado.lacunas.join(" ")).toMatch(/Prefeito/);
  });
});
