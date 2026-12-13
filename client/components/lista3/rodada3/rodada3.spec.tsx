import { render, screen } from "@testing-library/react";
import { describe, expect, it } from "vitest";
import { AlertasClima } from "./AlertasClima";
import { CalendarioEleitoral } from "./CalendarioEleitoral";
import { ProcessoSimples } from "./ProcessoSimples";
import { BeneficiosSociais } from "./BeneficiosSociais";
import { ConcursosPublicos } from "./ConcursosPublicos";

// FIXTURES FICTÍCIAS: nomes/valores abaixo não são reais.
describe("lista3 rodada3 — componentes com aviso, lacuna e rótulos", () => {
  it("item 11: vigente e expirado rotulados, aviso de emergência", () => {
    const alerta = {
      id: "a1", origem: "INMET fictício", tipoEvento: "Chuvas fictícias", severidade: "laranja" as const,
      areaDescricao: "Região fictícia", inicio: "2026-12-12T08:00:00-03:00", validadeAte: "2026-12-13T08:00:00-03:00",
      descricaoOficial: "Aviso fictício.", instrucoesOficiais: [], estado: "vigente" as const,
      rotulo: "Vigente segundo o aviso oficial", fonte: { nome: "Fonte fictícia", url: "https://www.gov.br/x" }, lacunas: [],
    };
    render(<AlertasClima dados={{ vigentes: [alerta], historicoExpirados: [{ ...alerta, id: "a2", estado: "expirado", rotulo: "Expirado — validade encerrada" }], aviso: "Em emergência ligue 193. Este portal não envia alertas.", lacuna: null }} />);
    expect(screen.getByText(/Vigentes agora/)).toBeTruthy();
    expect(screen.getByText(/Histórico \(expirados/)).toBeTruthy();
    expect(screen.getByText(/não envia alertas/)).toBeTruthy();
  });

  it("item 12: sem data confirmada não afirma prazo; orientação sem dado pessoal", () => {
    render(
      <CalendarioEleitoral
        dados={{
          proximos: [], documentosCitadosNasFontes: [], aviso: "Confira no TSE.", lacuna: null,
          semDataConfirmada: [{ id: "e1", titulo: "Prazo fictício", tipo: "prazo", data: null, descricao: "x", documentosNecessarios: [], fonte: { nome: "TSE fictício", url: "https://www.tse.jus.br" }, lacunas: ["data não confirmada"] }],
          orientacaoLocalVotacao: { passos: ["Use o e-Título oficial."], lacuna: "Só a Justiça Eleitoral fornece." },
        }}
      />,
    );
    expect(screen.getByText(/Sem data confirmada/)).toBeTruthy();
    expect(screen.getByText(/sem coletar dado pessoal/)).toBeTruthy();
  });

  it("item 13: tradução ao lado do texto oficial; segredo é só lacuna", () => {
    const base = {
      numeroProcesso: "0000001-68.2026.8.26.0100", tribunal: "TJ fictício", classeNome: "Classe fictícia",
      orgaoJulgadorNome: null, partes: [{ rotulo: "M. E. F.", tipo: "autora" }],
      movimentos: [{ dataHora: "2026-12-01T10:00:00-03:00", textoOficial: "Conclusos para decisão", textoSimples: "Está com o juiz.", traduzidoPorRegra: true }],
      glossario: [{ termo: "conclusos", definicao: "Na mesa do juiz." }],
      fonte: { nome: "Tribunal fictício", url: "https://www.tjsp.jus.br" }, lacuna: null, aviso: "Não é aconselhamento jurídico.",
    };
    const { rerender } = render(<ProcessoSimples dados={{ ...base, segredoDeJustica: false }} />);
    expect(screen.getByRole("table")).toBeTruthy();
    expect(screen.getByText("Conclusos para decisão")).toBeTruthy();
    expect(screen.getByText(/M\. E\. F\./)).toBeTruthy();
    rerender(<ProcessoSimples dados={{ ...base, segredoDeJustica: true, movimentos: [], partes: [], glossario: [], lacuna: "Processo sob segredo de justiça: não exibido." }} />);
    expect(screen.getByText(/segredo de justiça/)).toBeTruthy();
    expect(screen.queryByRole("table")).toBeNull();
  });

  it("item 14: resultado sempre 'confirme no órgão', com link oficial", () => {
    render(
      <BeneficiosSociais
        dados={{
          aviso: "Não decide elegibilidade: pode ter direito, confirme no órgão.", lacuna: null,
          resultados: [{ beneficioId: "b1", nome: "Benefício Fictício", orgao: "Órgão fictício", regraOficialResumo: "Regra fictícia.", linkOficial: "https://www.gov.br/x", fonte: { nome: "Fonte fictícia", url: "https://www.gov.br/y" }, resultado: "pode_ter_direito_confirme_no_orgao", frase: "pode ter direito, confirme no órgão" }],
        }}
      />,
    );
    expect(screen.getByText(/pode ter direito — confirme no órgão/i)).toBeTruthy();
    expect(screen.getByRole("link", { name: /Inscrição\/informação no órgão oficial/ })).toBeTruthy();
  });

  it("item 15: tabela com lacuna de salário e expirados ocultos contados", () => {
    render(
      <ConcursosPublicos
        dados={{
          expiradosOcultos: 2, lacuna: null,
          concursos: [{ id: "c1", orgao: "Prefeitura Fictícia", cargo: "Cargo fictício", vagas: null, salarioReais: null, escolaridade: "medio", cidadeNome: "Cidade Fictícia", uf: "SP", inscricaoFim: "2026-12-31", linkEditalOficial: "https://www.gov.br/edital", estado: "inscricoes_abertas", rotulo: null, lacunas: [] }],
        }}
      />,
    );
    expect(screen.getByRole("table")).toBeTruthy();
    expect(screen.getByText(/2 edital\(is\) expirado\(s\) fora/)).toBeTruthy();
    expect(screen.getAllByText(/Não publicado \(lacuna\)/).length).toBeGreaterThan(0);
  });
});
