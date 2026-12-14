/** Lista 50 · Rodada 3 — componentes com fixtures sintéticas rotuladas. */
import { render, screen } from "@testing-library/react";
import { describe, expect, it } from "vitest";
import { PaginaMunicipioView, type PaginaMunicipioDados } from "./PaginaMunicipioLigada";
import { CombustivelLigado, ComparacaoLigada, TransporteLigado } from "./SecoesLigadas";

const lacuna = (motivo: string) => ({
  status: "lacuna" as const, dados: null, lacunas: [{ status: "sem-dado", motivo }],
});

const paginaLacuna: PaginaMunicipioDados = {
  municipio: { codigoIbge: "9999999", nome: "Cidade Fictícia", uf: "SP" },
  ano: 2024,
  cobertura: { comDado: 0, parciais: 0, lacunas: 6, indisponiveis: 0, totalSecoes: 6 },
  secoes: {
    orcamento: lacuna("Orçamento ainda não ligado (fixture)."),
    contratosRanking: lacuna("Contratos ainda não ligados (fixture)."),
    aditivosAlerta: lacuna("Aditivos ainda não ligados (fixture)."),
    combustivel: lacuna("ANP ainda não ligada (fixture)."),
    transporte: lacuna("Transporte sem adaptador (fixture)."),
    indicadores: lacuna("Indicadores ainda não ligados (fixture)."),
  },
  nota: "Nenhuma seção usa dado de outra cidade (fixture).",
};

describe("item 21 — página do município ligada", () => {
  it("todas as seções em lacuna nomeada, cobertura visível, sem piloto nem zero", () => {
    const { container } = render(<PaginaMunicipioView dados={paginaLacuna} />);
    expect(screen.getByRole("heading", { name: /Cidade Fictícia/ })).toBeTruthy();
    expect(container.textContent).toContain("6 em lacuna");
    expect(container.textContent).toContain("não é zero");
    expect(container.textContent).not.toContain("São Paulo");
    expect(container.textContent).not.toContain("R$ 0");
  });
});

describe("item 27 — combustível ligado", () => {
  it("mostra amostra, semana e comparação; amostra pequena sinalizada", () => {
    render(
      <CombustivelLigado
        secao={{
          status: "parcial",
          lacunas: [{ status: "nao-calculado", motivo: "Amostra pequena (fixture)." }],
          dados: {
            estado: "ok", produto: "GASOLINA", unidade: "R$/litro",
            semanaMaisRecente: "2026-01-04", coletasSemanaMaisRecente: 3, amostraPequena: true,
            serie: [{ semanaInicio: "2026-01-04", coletas: 3, precoMedio: 5.5, precoMinimo: 5.2, precoMaximo: 5.9 }],
            comparacao: {
              semanaInicio: "2026-01-04",
              estado: { precoMedioPonderado: 5.6, coletas: 100, municipios: 20 },
              nacional: null,
            },
            limitacoes: ["Amostra de revendas (fixture)."],
            fonte: { nome: "ANP (fixture)", pagina: "https://www.gov.br/anp" },
          },
        }}
      />,
    );
    expect(screen.getAllByText(/amostra pequena/i).length).toBeGreaterThan(0);
    expect(screen.getByText(/3 coleta\(s\)/)).toBeTruthy();
    expect(screen.getByText(/Mesma semana/)).toBeTruthy();
  });
});

describe("item 28 — transporte além de SP", () => {
  it("cidade sem registro mostra checklist e não empresta tarifa", () => {
    const { container } = render(
      <TransporteLigado
        secao={{
          status: "lacuna",
          lacunas: [{ status: "sem-dado", motivo: "Sem adaptador validado (fixture)." }],
          dados: {
            resposta: {
              estado: "sem-dado", municipioNome: "Cidade Fictícia", uf: "SP",
              orgaoGestor: null, tarifa: null,
              subsidioPorPassageiro: { status: "sem-subsidio" }, lacunas: [],
            },
            faltaMapear: ["identificar o órgão gestor (fixture)"],
          },
        }}
      />,
    );
    expect(container.textContent).toContain("O que falta mapear");
    expect(container.textContent).toContain("não são usados aqui");
    expect(container.textContent).not.toContain("R$");
  });
});

describe("item 30 — comparação ligada", () => {
  it("lado a lado sem vencedora; cidade sem registro fora da tabela", () => {
    const { container } = render(
      <ComparacaoLigada
        secao={{
          status: "parcial",
          lacunas: [],
          dados: {
            indicadorId: "cobertura-aps", ano: 2024,
            resultado: {
              status: "comparavel",
              definicao: "Definição fictícia de teste",
              unidade: "% da população",
              motivosNaoComparavel: [],
              linhas: [
                { municipio: "Cidade Fictícia", uf: "SP", periodo: "2024", valor: 80, lacuna: null, fonte: { nome: "Fonte oficial fictícia", url: "https://exemplo.gov.br", coletadoEm: "2026-01-10" } },
                { municipio: "Outra Fictícia", uf: "SP", periodo: "2024", valor: 70, lacuna: null, fonte: { nome: "Fonte oficial fictícia", url: "https://exemplo.gov.br", coletadoEm: "2026-01-10" } },
              ],
              amplitude: 10,
              aviso: "Não há vencedora (fixture).",
            },
            semRegistro: [{ codigoIbge: "3304557", nome: "Rio de Janeiro", uf: "RJ" }],
            aviso: "Mesma régua e mesmo ano. Não há vencedora.",
          },
        }}
      />,
    );
    expect(container.textContent).toContain("Não há vencedora");
    expect(container.textContent).toContain("Fora da tabela");
    expect(container.textContent).not.toMatch(/melhor gestão é|venceu/);
  });
});
