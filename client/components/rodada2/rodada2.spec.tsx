import { render, screen } from "@testing-library/react";
import { describe, expect, it } from "vitest";
import type { PoliticianListItem } from "@shared/api";
import { montarComparacao } from "./comparadorModelo";
import { ComparadorPoliticos } from "./ComparadorPoliticos";
import { DiscursoVoto } from "./DiscursoVoto";
import { TrackerPromessas } from "./TrackerPromessas";

// FIXTURES FICTÍCIAS: nomes/valores abaixo não são de pessoas reais.
function politico(parcial: Partial<PoliticianListItem>): PoliticianListItem {
  return {
    id: 1, slug: "ficticio", nome: "Política Fictícia A", cargo: "Deputada fictícia",
    partido: "PF", partidoNome: "Partido Fictício", estado: "SP", regiao: "Sudeste",
    casa: "Casa fictícia", fotoUrl: null, updatedAt: "2026-01-01", statusAtual: null,
    scoreRisco: 0, nivelRisco: "", ideologiaEstimada: "", resumo: "", ...parcial,
  };
}
const fonteOficial = { nome: "Fonte oficial fictícia", url: "https://example.gov.br/ficticio", tipo: "oficial" as const };

describe("item 8 — comparador: mesma régua, lacuna visível, zero real preservado", () => {
  it("campo ausente vira lacuna (não zero); zero publicado continua zero", () => {
    const linhas = montarComparacao(
      politico({ nome: "A Fictícia" }),
      politico({ id: 2, nome: "B Fictício", partido: null, partidoNome: null }),
      [{ chave: "presenca", rotulo: "Presenças (fictício)", valorA: 0, valorB: null, periodoA: "2025", periodoB: "2025" }],
    );
    const partido = linhas.find((l) => l.chave === "partido")!;
    expect(partido.b.lacuna).toBe(true);
    expect(partido.b.valor).toBeNull();
    const presenca = linhas.find((l) => l.chave === "presenca")!;
    expect(presenca.a).toMatchObject({ valor: 0, lacuna: false, texto: "0" });
    expect(presenca.b.lacuna).toBe(true);
    expect(presenca.comparavel).toBe(false);
  });

  it("períodos diferentes são marcados como não comparáveis", () => {
    const linhas = montarComparacao(politico({}), politico({ id: 2 }), [
      { chave: "gasto", rotulo: "Gasto fictício", valorA: 10, valorB: 20, periodoA: "2024", periodoB: "2025" },
    ]);
    const gasto = linhas.find((l) => l.chave === "gasto")!;
    expect(gasto.comparavel).toBe(false);
    expect(gasto.aviso).toMatch(/Períodos diferentes/);
  });

  it("tabela acessível com caption, escopos e lacuna rotulada", () => {
    render(<ComparadorPoliticos politicoA={politico({})} politicoB={politico({ id: 2, nome: "Político Fictício B", estado: null })} />);
    expect(screen.getByRole("table")).toBeTruthy();
    expect(screen.getByText(/mesmos campos, mesma régua/)).toBeTruthy();
    expect(screen.getAllByText(/Sem dado na base \(lacuna, não é zero\)/).length).toBeGreaterThan(0);
    expect(document.body.textContent).not.toMatch(/vencedor: /i);
  });
});

describe("item 6 — componente discurso × voto sem rótulo automático", () => {
  const item = {
    politicoNome: "Política Fictícia A",
    posicao: { tema: "Tema fictício", texto: "Sou favorável (fictício).", sentido: "favoravel" as const, data: "2025-03-01", fonte: fonteOficial },
    voto: { casa: "Casa fictícia", materia: { tipo: "PL", numero: "1", ano: 2025 }, dataVotacao: "2025-06-01", votoRotuloBruto: "Não", fonte: fonteOficial },
    estado: "aguardando_contexto" as const,
    faltas: ["revisão de contexto por pessoa identificada"],
  };

  it("mostra os dois lados e diz que não rotula incoerência automaticamente", () => {
    render(<DiscursoVoto item={item} />);
    expect(screen.getByText(/O que declarou/)).toBeTruthy();
    expect(screen.getByText(/Como votou/)).toBeTruthy();
    expect(screen.getByText(/não rotula incoerência automaticamente/)).toBeTruthy();
    expect(document.body.textContent).not.toMatch(/incoerente/i);
  });

  it("lado ausente é lacuna explícita", () => {
    render(<DiscursoVoto item={{ ...item, voto: null, estado: "sem_dois_lados" }} />);
    expect(screen.getByText(/Sem voto nominal documentado/)).toBeTruthy();
  });
});

describe("item 7 — tracker de promessas", () => {
  it("lista vazia é lacuna da base; notícia é rotulada como camada separada", () => {
    const { rerender } = render(<TrackerPromessas politicoNome="Política Fictícia A" promessas={[]} />);
    expect(screen.getByText(/Nenhuma promessa documentada/)).toBeTruthy();
    rerender(
      <TrackerPromessas
        politicoNome="Política Fictícia A"
        promessas={[{
          id: "p1", texto: "Promessa fictícia.", tema: "Tema fictício", feitaEm: "2025-01-15",
          fonte: fonteOficial, prazoDescricao: "Até o fim de 2025 (fictício)", status: "registrada",
          evidencias: [{ descricao: "Matéria fictícia", tipo: "noticia", data: "2025-06-01", fonte: { nome: "Jornal fictício", url: "https://example.com/n", tipo: "noticia" } }],
          contraditorio: { resultado: "nao_buscado" },
        }]}
      />,
    );
    expect(screen.getByText(/Registrada \(aguardando evidência\)/)).toBeTruthy();
    expect(screen.getByText(/Notícia \(camada separada, não é prova oficial\)/)).toBeTruthy();
    expect(screen.getByText(/Contraditório ainda não buscado/)).toBeTruthy();
  });
});
