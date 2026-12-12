import { render, screen } from "@testing-library/react";
import { describe, expect, it } from "vitest";
import { RedeRelacoes } from "./RedeRelacoes";
import { LicitacoesCidade } from "./LicitacoesCidade";
import { DiarioOficialTraduzido } from "./DiarioOficialTraduzido";
import { CalendarioVigencia } from "./CalendarioVigencia";
import { DividaPublica } from "./DividaPublica";

// FIXTURES FICTÍCIAS: nomes/valores abaixo não são reais.
describe("lista2 rodada2 — componentes com aviso, lacuna e lista equivalente", () => {
  it("item 6: aviso visível + lista acessível equivalente ao grafo", () => {
    render(
      <RedeRelacoes
        dados={{
          aviso: "Uma relação registrada não é acusação de irregularidade.",
          nos: [
            { id: "a", tipo: "doador", rotulo: "Doadora Fictícia" },
            { id: "b", tipo: "politico", rotulo: "Político Fictício" },
          ],
          arestas: [{ id: "e1", deId: "a", paraId: "b", tipo: "doacao_registrada", data: "2024-09-01" }],
          nosSemRelacaoDocumentada: [{ id: "c", tipo: "empresa", rotulo: "Empresa Fictícia" }],
          listaAcessivel: [{
            arestaId: "e1",
            texto: "Doadora Fictícia — doação registrada em 2024-09-01 — Político Fictício.",
            fonteNome: "TSE fictício", fonteUrl: "https://example.gov.br/x", data: "2024-09-01",
          }],
          lacuna: null,
        }}
      />,
    );
    expect(screen.getByText(/não é acusação/)).toBeTruthy();
    expect(screen.getByText(/As mesmas relações, em lista/)).toBeTruthy();
    expect(screen.getByRole("link", { name: /Fonte: TSE fictício/ })).toBeTruthy();
    expect(screen.getByText(/nenhuma ligação é inferida/)).toBeTruthy();
  });

  it("item 7: tabela com lacuna rotulada e vencedor não publicado", () => {
    render(
      <LicitacoesCidade
        lacuna={null}
        licitacoes={[{
          id: "1", objeto: "Objeto fictício", modalidade: null, valorEstimado: null,
          encerramentoPropostas: "2026-12-20", situacaoPublicada: null, orgao: "Prefeitura Fictícia",
          fonteUrl: "https://example.gov.br/edital", estado: "aberta", vencedor: null, lacunas: [],
        }]}
      />,
    );
    expect(screen.getByRole("table")).toBeTruthy();
    expect(screen.getAllByText(/Não publicad[oa] \(lacuna\)/).length).toBe(2);
    expect(screen.getByText(/Ainda não publicado nesta coleta/)).toBeTruthy();
  });

  it("item 8: fato e interpretação separados, resumo rotulado", () => {
    render(
      <DiarioOficialTraduzido
        lacuna={null}
        publicacoes={[{
          fato: {
            id: "1", orgao: "Órgão Fictício", tipoAto: "nomeacao", numero: "1/2026",
            dataPublicacao: "2026-12-10", titulo: "Ato fictício",
            fonteNome: "Diário fictício", fonteUrl: "https://example.gov.br/do",
          },
          interpretacao: {
            rotulo: "Interpretação automática por regras — não é a fonte.",
            resumoSimples: "Pessoa Fictícia assumiu um cargo fictício.", lacuna: null,
          },
        }]}
      />,
    );
    expect(screen.getByText(/Fato publicado:/)).toBeTruthy();
    expect(screen.getByText(/não é a fonte/)).toBeTruthy();
    expect(screen.getByRole("link", { name: /Texto oficial/ })).toBeTruthy();
  });

  it("item 9: vigência confirmada com data; sem confirmação sem data presumida", () => {
    const base = {
      lei: { id: "1", rotulo: "Lei fictícia", ementa: "Ementa fictícia", dataPublicacao: "2026-12-01", fonte: { nome: "DO fictício", url: "https://example.gov.br/lei" } },
      quemAfeta: [], lacunas: [],
    };
    render(
      <CalendarioVigencia
        lacuna={null}
        proximas={[{ ...base, vigencia: { estado: "confirmada", dataVigencia: "2027-03-01", comoCalculado: "Vacatio do texto oficial." } }]}
        jaEmVigor={[]}
        semVigenciaConfirmada={[{ ...base, lei: { ...base.lei, id: "2", rotulo: "Lei fictícia 2" }, vigencia: { estado: "vigencia_nao_confirmada", dataVigencia: null, lacuna: "trecho não coletado" } }]}
      />,
    );
    expect(screen.getByText(/2027-03-01/)).toBeTruthy();
    expect(screen.getByText(/Vigência ainda não confirmada/)).toBeTruthy();
    expect(screen.getByText(/sem data presumida/)).toBeTruthy();
  });

  it("item 10: fórmula visível, aviso e lacunas listadas", () => {
    render(
      <DividaPublica
        dados={{
          estoque: null,
          jurosPeriodo: {
            valorReais: 365, ano: 2025, diasPeriodo: 365, custoPorDia: 1,
            formulaPorDia: "365 ÷ 365 dias do período", porHabitante: null, formulaPorHabitante: null,
            fonte: { nome: "Tesouro fictício", url: "https://example.gov.br/d" },
          },
          lacunas: ["estoque da dívida não consta nesta coleta"],
          aviso: "Custo por habitante não é o que cada pessoa pagou.",
        }}
      />,
    );
    expect(screen.getByText(/365 ÷ 365 dias/)).toBeTruthy();
    expect(screen.getByText(/não é o que cada pessoa pagou/)).toBeTruthy();
    expect(screen.getByText(/estoque da dívida não consta/)).toBeTruthy();
  });
});
