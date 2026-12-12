import { render, screen } from "@testing-library/react";
import { describe, expect, it } from "vitest";
import { Eleicao2026, ParaOndeVaiImposto, PerfilEmpresa, Supersalarios } from "./componentes";

const base = {
  status: "lacuna" as const, fonte: "Fonte oficial de teste", fonteUrl: null,
  periodo: null, limitacoes: [], lacunas: ["Lacuna de teste visível."],
};

describe("componentes lista2/rodada1", () => {
  it("eleição em preparação mostra calendário e lacuna, sem candidato inventado", () => {
    render(<Eleicao2026 env={{ ...base, dados: {
      fase: "preparacao", uf: "SP",
      calendario: [{ data: "2026-10-04", ate: null, evento: "1º turno" }],
      porCargo: [{ cargo: "governador", rotulo: "Governador", candidatos: [] }],
    } }} />);
    expect(screen.getByText(/04\/10\/2026/)).toBeTruthy();
    expect(screen.getByText(/Lacuna de teste/)).toBeTruthy();
    expect(screen.getByText(/Nenhuma candidatura oficial/)).toBeTruthy();
  });

  it("imposto mostra R$ de cada R$ 100 e a fórmula", () => {
    render(<ParaOndeVaiImposto env={{ ...base, status: "ok", lacunas: [], dados: {
      ente: "São Paulo/SP", formula: "100 × função ÷ total", totalCents: 100_000,
      funcoes: [{ funcao: "Saúde", valorCents: 30_000, por100Reais: 30 }],
    } }} />);
    expect(screen.getByText(/R\$ 30,00 de cada R\$ 100/)).toBeTruthy();
  });

  it("supersalários e empresa exibem lacuna em vez de conclusão", () => {
    render(<Supersalarios env={{ ...base, dados: {
      teto: { tetoCents: 4_636_619, fonte: "Subsídio STF" }, acimaDoTeto: [],
    } }} />);
    expect(screen.getByText(/não é atestado/)).toBeTruthy();
    render(<PerfilEmpresa env={{ ...base, dados: {
      cnpjFormatado: "83.074.302/0001-31", razaoSocial: null, totalRecebidoCents: null,
      porOrgao: [], sancoes: [], socios: [],
    } }} />);
    expect(screen.getByText(/desconhecido/)).toBeTruthy();
    expect(screen.getByText(/antes de concluir que não há sanção/)).toBeTruthy();
  });
});
