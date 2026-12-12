import { fireEvent, render, screen } from "@testing-library/react";
import { describe, expect, it } from "vitest";
import CombustivelCidade, { combustivelCidadeUrl, type CombustivelCidadeDados } from "./CombustivelCidade";

// Fixture sintética; valores de teste, não coleta real da ANP.
const DADOS_OK: CombustivelCidadeDados = {
  status: "ok",
  detalhe: "Preço médio da amostra.",
  municipio: { ibgeId: 3550308, nome: "São Paulo", uf: "SP" },
  produto: "GASOLINA",
  unidade: "R$ / litro",
  serie: [
    {
      semanaInicio: "2026-11-23",
      coletas: 42,
      precoMedio: 6.2,
      precoMinimo: 5.99,
      precoMaximo: 6.49,
      primeiraColeta: "2026-11-24",
      ultimaColeta: "2026-11-27",
      arquivoUrl: "https://exemplo.test/anp.csv",
      coletadoEm: "2026-12-01T09:00:00.000Z",
    },
    {
      semanaInicio: "2026-11-16",
      coletas: 40,
      precoMedio: 6.0,
      precoMinimo: 5.89,
      precoMaximo: 6.29,
      primeiraColeta: "2026-11-17",
      ultimaColeta: "2026-11-20",
      arquivoUrl: "https://exemplo.test/anp.csv",
      coletadoEm: "2026-12-01T09:00:00.000Z",
    },
  ],
  comparacao: {
    semanaInicio: "2026-11-23",
    estado: { precoMedioPonderado: 6.1, coletas: 500, municipios: 80 },
    nacional: { precoMedioPonderado: 6.3, coletas: 5000, municipios: 400 },
  },
  cobertura: { semanaMaisRecente: "2026-11-23", municipiosNaSemanaMaisRecente: 400, coletadoEm: "2026-12-01T09:00:00.000Z" },
  decomposicao: {
    status: "indisponivel",
    motivo: "Sem decomposição: o CSV da ANP é o preço final de revenda e não separa produto, impostos, distribuição e margem.",
  },
  limitacoes: ["Pesquisa por amostra de revendas da ANP: a média é da amostra coletada."],
  fonte: { nome: "ANP · Série Histórica de Preços de Combustíveis", pagina: "https://www.gov.br/anp" },
};

describe("CombustivelCidade", () => {
  it("mostra média da amostra com coletas, semana, comparação da mesma semana e fonte", () => {
    render(<CombustivelCidade dados={DADOS_OK} />);
    const texto = document.body.textContent || "";
    expect(texto).toMatch(/R\$\s?6,20/);
    expect(texto).toMatch(/42 coletas/);
    expect(texto).toMatch(/Semana de 23\/11\/2026/);
    expect(texto).toMatch(/Fato com fonte/);
    expect(texto).toMatch(/estado R\$\s?6,10/);
    expect(texto).toMatch(/Brasil R\$\s?6,30/);
    expect(screen.getByRole("link", { name: /ANP · Série Histórica/ })).toBeTruthy();
  });

  it("decomposição é lacuna honesta, sem inventar fatias de imposto/margem", () => {
    render(<CombustivelCidade dados={DADOS_OK} />);
    expect(screen.getByRole("heading", { name: "Do que é feito esse preço?" })).toBeTruthy();
    expect(document.body.textContent).toMatch(/não separa produto, impostos, distribuição e margem/);
  });

  it("impacto por perfil mostra premissas editáveis e o cálculo; trocar premissa recalcula", () => {
    render(<CombustivelCidade dados={DADOS_OK} />);
    // Padrão carro: 1000 km ÷ 10 km/l = 100 l × R$ 6,20 = R$ 620; delta vs semana anterior: 100 × R$ 0,20 = R$ 20.
    expect(document.body.textContent).toMatch(/100 litros\/mês/);
    expect(document.body.textContent).toMatch(/R\$\s?620,00 por mês/);
    expect(document.body.textContent).toMatch(/R\$\s?20,00 no mês/);
    expect(document.body.textContent).toMatch(/Inferência a partir dos dados/);
    expect(document.body.textContent).toMatch(/Repasse para frete.*hipótese sem fonte/);
    fireEvent.change(screen.getByLabelText("Km por mês (premissa)"), { target: { value: "500" } });
    expect(document.body.textContent).toMatch(/R\$\s?310,00 por mês/);
    fireEvent.click(screen.getByRole("button", { name: /Entregador/ }));
    expect(document.body.textContent).toMatch(/400 litros\/mês/);
  });

  it("município fora da amostra e sem-dados são estados honestos, sem preço", () => {
    const { rerender } = render(
      <CombustivelCidade
        dados={{
          ...DADOS_OK,
          status: "municipio-sem-coleta",
          detalhe: "Este município não aparece na amostra da ANP no período consultado. Isso é lacuna da amostra, não preço zero.",
          municipio: null,
          serie: [],
          comparacao: null,
        }}
      />,
    );
    expect(document.body.textContent).toMatch(/não preço zero/);
    expect(document.body.textContent).not.toMatch(/R\$\s?6,20/);
    rerender(
      <CombustivelCidade
        dados={{
          ...DADOS_OK,
          status: "sem-dados",
          detalhe: "Nenhuma coleta da ANP deste produto foi importada ainda.",
          municipio: null,
          serie: [],
          comparacao: null,
          cobertura: { semanaMaisRecente: null, municipiosNaSemanaMaisRecente: 0, coletadoEm: null },
        }}
      />,
    );
    expect(document.body.textContent).toMatch(/Nenhuma coleta da ANP/);
  });

  it("carregando/erro/sem município não inventam preço", () => {
    const { rerender } = render(<CombustivelCidade carregando recorteLabel="São Paulo · SP" />);
    expect(screen.getByRole("status").textContent).toMatch(/Consultando preços/);
    rerender(<CombustivelCidade erro />);
    expect(screen.getByRole("alert").textContent).toMatch(/falha de consulta, não ausência de coleta/);
    rerender(<CombustivelCidade />);
    expect(document.body.textContent).toMatch(/Selecione um município/);
  });

  it("unidade diferente de R$/litro não vira custo por km", () => {
    render(
      <CombustivelCidade
        dados={{ ...DADOS_OK, produto: "GLP", unidade: "R$ / 13 kg", comparacao: null }}
      />,
    );
    expect(document.body.textContent).toMatch(/Não calculado para Glp/);
    expect(screen.queryByLabelText("Km por mês (premissa)")).toBeNull();
  });

  it("combustivelCidadeUrl monta a rota com ibgeId ou state+city", () => {
    expect(combustivelCidadeUrl({ ibgeId: 3550308, produto: "GASOLINA" })).toBe(
      "/api/local/combustivel?ibgeId=3550308&produto=GASOLINA",
    );
    expect(combustivelCidadeUrl({ state: "SP", city: "São Paulo" })).toBe(
      "/api/local/combustivel?state=SP&city=S%C3%A3o+Paulo",
    );
  });
});
