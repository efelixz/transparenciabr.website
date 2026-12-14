import { render, screen } from "@testing-library/react";
import { describe, expect, it } from "vitest";
import IdadeDosDados from "./IdadeDosDados";
import CargosConfirmacao from "./CargosConfirmacao";
import PresencaOficial from "./PresencaOficial";

describe("lista50 rodada1 · componentes", () => {
  it("idade dos dados: desatualizado e sem data aparecem como lacuna, não como atual", () => {
    render(
      <IdadeDosDados
        fontes={[
          {
            fonte: "Planalto · Ministros",
            fonteUrl: "https://www.gov.br/planalto",
            coletadoEm: "2026-11-01T00:00:00Z",
            atualizadoNaFonteEm: null,
            cadenciaDias: 1,
            idadeDias: 42,
            estado: "desatualizado",
            rotulo: "coletado há cerca de 1 mês",
            lacuna: {
              codigo: "dado_desatualizado",
              descricao: "Última coleta há 42 dias.",
              fonteEsperada: "Planalto",
              fonteUrl: null,
            },
          },
          {
            fonte: "STF · Composição Atual",
            fonteUrl: null,
            coletadoEm: null,
            atualizadoNaFonteEm: null,
            cadenciaDias: 1,
            idadeDias: null,
            estado: "sem_data_coleta",
            rotulo: "data de coleta não informada",
            lacuna: null,
          },
        ]}
      />,
    );
    expect(screen.getByText("desatualizado")).toBeTruthy();
    expect(screen.getByText("sem data de coleta")).toBeTruthy();
    expect(screen.getByText(/Última coleta há 42 dias/)).toBeTruthy();
  });

  it("governador eleito não vira 'em exercício'; lacuna não exibe nome", () => {
    render(
      <CargosConfirmacao
        cargos={[
          {
            officeCode: "governador",
            rotulo: "Governador(a) de SP",
            jurisdicao: "SP",
            estado: "eleito_sem_confirmacao_exercicio",
            pessoa: "Pessoa Teste da Silva",
            fonteNome: "TSE · consulta_cand 2026",
            fonteUrl: "https://cdn.tse.jus.br",
            fonteAtualizadaEm: null,
            lacuna: {
              codigo: "governador_exercicio_nao_confirmado",
              descricao: "Exercício atual não confirmado por fonte oficial estadual.",
              fonteEsperada: null,
              fonteUrl: null,
            },
          },
          {
            officeCode: "presidente-stf",
            rotulo: "Presidente do Supremo Tribunal Federal",
            jurisdicao: "BR",
            estado: "lacuna_fonte",
            pessoa: null,
            fonteNome: null,
            fonteUrl: null,
            fonteAtualizadaEm: null,
            lacuna: {
              codigo: "presidencia_stf_sem_confirmacao",
              descricao: "Titular não confirmado na página oficial.",
              fonteEsperada: "STF",
              fonteUrl: null,
            },
          },
        ]}
      />,
    );
    expect(screen.getByText(/Eleito\(a\) — exercício atual não confirmado/)).toBeTruthy();
    expect(screen.queryByText("Em exercício confirmado por fonte oficial")).toBeNull();
    expect(screen.getByText(/Titular não confirmado/)).toBeTruthy();
  });

  it("presença sem denominador não mostra percentual nem falta inferida", () => {
    render(
      <PresencaOficial
        resumo={{
          presencasRegistradas: 12,
          ausenciasRegistradas: null,
          ausenciasJustificadas: null,
          percentualPresenca: null,
          votosRecusadosComoPresenca: 3,
          lacunas: [
            {
              codigo: "sem_denominador_oficial_presenca",
              descricao: "Sem denominador oficial, não calculamos percentual.",
              fonteEsperada: null,
              fonteUrl: null,
            },
          ],
          nota: "Voto não é prova de presença.",
        }}
      />,
    );
    expect(screen.getByText(/12 presença\(s\)/)).toBeTruthy();
    expect(screen.queryByText(/%/)).toBeNull();
    expect(screen.getByText(/Voto não é prova de presença/)).toBeTruthy();
  });
});
