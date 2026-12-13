import { fireEvent, render, screen } from "@testing-library/react";
import { describe, expect, it, vi } from "vitest";
import CursosGratuitos from "./CursosGratuitos";
import FarmaciaPopular from "./FarmaciaPopular";
import Vacinacao from "./Vacinacao";
import ColetaLixo from "./ColetaLixo";
import ZeladoriaCidada from "./ZeladoriaCidada";

// Fixtures sintéticas de apresentação (não são dados reais).
const FONTE = { nome: "Fonte oficial (fixture)", url: "https://www.gov.br/fixture", coletadoEm: "2026-12-13" };

describe("CursosGratuitos (item 16)", () => {
  it("expirado aparece rotulado e sem link de inscrição; vigente tem link oficial", () => {
    render(
      <CursosGratuitos
        dados={{
          vigentes: [
            {
              titulo: "Curso Vigente Fixture",
              orgaoOfertante: "Órgão Fixture",
              modalidade: "online",
              cargaHorariaHoras: 20,
              certificado: "sim",
              inscricaoUrl: "https://www.gov.br/fixture/inscricao",
              inscricoesAte: "2027-01-31",
              situacao: "vigente",
              fonte: FONTE,
            },
          ],
          semPrazoInformado: [],
          expirados: [
            {
              titulo: "Curso Expirado Fixture",
              orgaoOfertante: "Órgão Fixture",
              certificado: "nao-informado-na-fonte",
              inscricaoUrl: "https://www.gov.br/fixture/antigo",
              inscricoesAte: "2026-01-01",
              situacao: "expirado",
              fonte: FONTE,
            },
          ],
          lacuna: null,
          nota: "Confirme no link oficial.",
        }}
      />,
    );
    expect(screen.getByText("Expirado")).toBeTruthy();
    expect(screen.getByText(/certificado não informado na fonte/)).toBeTruthy();
    expect(screen.getAllByRole("link", { name: /Inscrição no site oficial/ })).toHaveLength(1);
  });

  it("sem dados é lacuna, não lista vazia muda", () => {
    render(<CursosGratuitos dados={null} />);
    expect(screen.getByText(/ainda não foi carregado/)).toBeTruthy();
  });
});

describe("FarmaciaPopular (item 17)", () => {
  it("sem apuração, disponibilidade é desconhecida — nunca prometida", () => {
    render(
      <FarmaciaPopular
        rotuloCidade="Cidade Fixture/SP"
        dados={{
          unidades: [
            { id: "u1", nome: "Farmácia Fixture", municipioNome: "Cidade Fixture", uf: "SP", fonte: FONTE },
          ],
          medicamentos: [],
          estoquePorUnidade: {},
          lacunas: [{ status: "sem-dado", motivo: "Sem apuração de estoque datada." }],
          nota: "Não promete disponibilidade.",
        }}
      />,
    );
    expect(screen.getByText(/desconhecida aqui/)).toBeTruthy();
    expect(screen.getByText(/Não presuma que há ou que falta/)).toBeTruthy();
  });

  it("estoque antigo é rotulado desatualizado com data de apuração", () => {
    render(
      <FarmaciaPopular
        dados={{
          unidades: [
            { id: "u1", nome: "Farmácia Fixture", municipioNome: "Cidade Fixture", uf: "SP", fonte: FONTE },
          ],
          medicamentos: [{ id: "m1", nome: "Medicamento Fixture", fonte: FONTE }],
          estoquePorUnidade: {
            u1: [
              {
                medicamentoId: "m1",
                medicamentoNome: "Medicamento Fixture",
                disponivel: true,
                apuradoEm: "2026-11-01",
                desatualizado: true,
                aviso: "Apuração antiga: confirme na unidade.",
                fonte: FONTE,
              },
            ],
          },
          lacunas: [],
          nota: "Nota fixture.",
        }}
      />,
    );
    expect(screen.getByText(/Apuração desatualizada/)).toBeTruthy();
    expect(screen.getByText(/01\/11\/2026/)).toBeTruthy();
  });
});

describe("Vacinacao (item 18)", () => {
  it("mostra regra da idade, campanha vigente e aviso de não substituir profissional", () => {
    render(
      <Vacinacao
        dados={{
          idadeMesesConsultada: 6,
          regrasParaIdade: [
            {
              vacina: "Vacina Fixture",
              doseDescricao: "dose fixture",
              idadeMinMeses: 0,
              idadeMaxMeses: 11,
              fonte: FONTE,
            },
          ],
          calendarioColetado: [],
          campanhasVigentes: [
            {
              nome: "Campanha Fixture",
              publicoDescricao: "público fixture",
              inicioEm: "2026-12-01",
              fimEm: "2026-12-31",
              fonte: FONTE,
            },
          ],
          campanhasFuturas: [],
          campanhasEncerradas: [],
          postos: [],
          lacunas: [],
          aviso: "Não substitui a orientação de profissional de saúde.",
        }}
      />,
    );
    expect(screen.getByText(/Vacina Fixture/)).toBeTruthy();
    expect(screen.getByRole("heading", { name: /Campanhas vigentes/ })).toBeTruthy();
    expect(screen.getByText(/Não substitui/)).toBeTruthy();
  });
});

describe("ColetaLixo (item 19)", () => {
  it("mostra dias/horário da fonte e lacuna da cidade sem coleta", () => {
    render(
      <ColetaLixo
        dados={{
          municipioNome: "Cidade Fixture",
          registros: [
            {
              tipo: "domiciliar",
              municipioNome: "Cidade Fixture",
              uf: "SP",
              bairroOuRegiao: "Centro Fixture",
              dias: ["seg", "qua"],
              horarioInicio: "07:00",
              fonte: FONTE,
            },
          ],
          lacunas: [{ status: "sem-dado", motivo: "Sem dado oficial de ecopontos para este município." }],
          nota: "Confirme na prefeitura.",
        }}
      />,
    );
    expect(screen.getByText(/segunda, quarta/)).toBeTruthy();
    expect(screen.getByText(/a partir das 07:00/)).toBeTruthy();
    expect(screen.getByText(/Sem dado oficial aqui/)).toBeTruthy();
  });
});

describe("ZeladoriaCidada (item 20)", () => {
  it("sem onEnviar: formulário desabilitado com lacuna, nunca finge envio", () => {
    render(
      <ZeladoriaCidada
        lacuna={{
          status: "indisponivel",
          motivo: "O reporte ainda não está aberto: falta store persistente e revisor.",
        }}
      />,
    );
    expect(screen.getByText(/falta store persistente e revisor/)).toBeTruthy();
    expect(screen.getByRole("button", { name: /Reporte ainda não aberto/ })).toHaveProperty("disabled", true);
    expect(screen.getByLabelText(/Tipo do problema/).closest("fieldset")).toHaveProperty("disabled", true);
    expect(screen.getByText(/nada é publicado direto/)).toBeTruthy();
    expect(screen.getByLabelText(/Seu nome \(opcional, nunca público\)/)).toBeTruthy();
  });

  it("com onEnviar: envia valores do formulário acessível", () => {
    const onEnviar = vi.fn();
    render(<ZeladoriaCidada onEnviar={onEnviar} />);
    fireEvent.change(screen.getByLabelText(/Descreva o problema/), {
      target: { value: "Buraco grande na esquina do bairro." },
    });
    fireEvent.change(screen.getByLabelText(/^Bairro$/), { target: { value: "Centro Fixture" } });
    fireEvent.click(screen.getByRole("button", { name: /Enviar para moderação/ }));
    expect(onEnviar).toHaveBeenCalledTimes(1);
    expect(onEnviar.mock.calls[0][0]).toMatchObject({
      categoria: "buraco-na-via",
      descricao: "Buraco grande na esquina do bairro.",
      bairro: "Centro Fixture",
      website: "",
    });
  });
});
