import { describe, expect, it } from "vitest";
import {
  fetchCamaraEventosDeputado,
  parseCamaraEventosDeputado,
  parseCamaraPresencaCsv,
  parseSenadoAgendaPresenca,
  resumirPresenca,
} from "./presencaAgenda";

const AGORA = new Date("2026-12-12T15:00:00-03:00");

// Fixture fiel ao formato oficial GET /deputados/{id}/eventos ({dados, links}).
const payloadCamara = {
  dados: [
    {
      id: 70001,
      uri: "https://dadosabertos.camara.leg.br/api/v2/eventos/70001",
      dataHoraInicio: "2026-12-10T14:00",
      dataHoraFim: "2026-12-10T19:30",
      situacao: "Encerrada",
      descricaoTipo: "Sessão Deliberativa",
      descricao: "Ordem do dia",
      localCamara: { nome: "Plenário Ulysses Guimarães", predio: "Anexo II", sala: null, andar: null },
      orgaos: [{ id: 180, sigla: "PLEN", nome: "Plenário", uri: "https://dadosabertos.camara.leg.br/api/v2/orgaos/180" }],
    },
    {
      id: 70002,
      dataHoraInicio: "2026-12-16T10:00",
      dataHoraFim: "2026-12-16T12:00",
      situacao: "Convocada",
      descricaoTipo: "Audiência Pública",
      descricao: "Tema futuro",
      localCamara: { nome: "Anexo II, Plenário 7" },
      orgaos: [{ id: 200, sigla: "CFT", nome: "Comissão de Finanças" }],
    },
    {
      id: 70003,
      dataHoraInicio: "2026-12-09T14:00",
      dataHoraFim: "2026-12-09T15:00",
      situacao: "Cancelada",
      descricaoTipo: "Sessão Deliberativa",
      descricao: null,
      localCamara: null,
      orgaos: [{ sigla: "PLEN" }],
    },
    { id: "quebrado" }, // sem situação/datas: não vira presença
  ],
  links: [{ rel: "self", href: "https://dadosabertos.camara.leg.br/api/v2/deputados/123/eventos" }],
};

describe("presença Câmara (API oficial)", () => {
  it("separa presença registrada, agenda futura e cancelada", () => {
    const registros = parseCamaraEventosDeputado(payloadCamara, "123", AGORA);
    const porId = new Map(registros.map((r) => [r.eventoId, r]));
    expect(porId.get("70001")?.presenca).toBe("registrada");
    expect(porId.get("70001")?.orgaoSigla).toBe("PLEN");
    expect(porId.get("70002")?.presenca).toBe("agenda");
    expect(porId.get("70003")?.presenca).toBe("nao_informada");
    expect(porId.get("quebrado")?.presenca).toBe("nao_informada");
  });

  it("sem denominador oficial não calcula percentual nem faltas", () => {
    const resumo = resumirPresenca(parseCamaraEventosDeputado(payloadCamara, "123", AGORA));
    expect(resumo.presencasRegistradas).toBe(1);
    expect(resumo.eventosAgenda).toBe(1);
    expect(resumo.percentualPresenca).toBeNull();
    expect(resumo.lacunas.join(" ")).toMatch(/denominador oficial/);
  });

  it("com denominador oficial e fonte, calcula percentual", () => {
    const resumo = resumirPresenca(parseCamaraEventosDeputado(payloadCamara, "123", AGORA), {
      denominadorSessoesElegiveis: 4,
      fonteDenominador: "lista oficial de sessões elegíveis",
    });
    expect(resumo.percentualPresenca).toBe(25);
  });

  it("rejeita payload sem lista dados", () => {
    expect(() => parseCamaraEventosDeputado({ erro: 1 }, "123")).toThrow(/dados/);
  });
});

describe("presença Câmara (arquivos anuais oficiais)", () => {
  it("cruza presença com evento encerrado e marca contexto incompleto sem metadados", () => {
    const registros = parseCamaraPresencaCsv(
      [
        { idEvento: "70001", idDeputado: "123" },
        { idEvento: "70001", idDeputado: "123" }, // duplicata
        { idEvento: "79999", idDeputado: "123" }, // sem metadados
        { idEvento: "70001", idDeputado: "999" }, // outro deputado
      ],
      [
        {
          id: "70001",
          situacao: "Encerrada",
          dataHoraInicio: "2026-12-10T14:00",
          dataHoraFim: "2026-12-10T19:30",
          descricaoTipo: "Sessão Deliberativa",
        },
      ],
      [{ idEvento: "70001", siglaOrgao: "PLEN" }],
      "123",
      AGORA,
    );
    expect(registros).toHaveLength(2);
    expect(registros.find((r) => r.eventoId === "70001")?.contextoCompleto).toBe(true);
    const semContexto = registros.find((r) => r.eventoId === "79999");
    expect(semContexto?.presenca).toBe("registrada");
    expect(semContexto?.contextoCompleto).toBe(false);
    expect(semContexto?.orgaoSigla).toBeNull();
  });
});

describe("Senado: só lista oficial, nunca inferir de voto", () => {
  const fonte = "https://legis.senado.leg.br/dadosabertos/plenario/lista/presenca";
  it("voto registrado sem lista de presença continua nao_informada", () => {
    const registros = parseSenadoAgendaPresenca(
      {
        Sessoes: {
          Sessao: [
            {
              CodigoSessao: "9001",
              DataSessao: "2026-12-10",
              TipoSessao: "Deliberativa Ordinária",
              Votacoes: { Votacao: { CodigoParlamentar: "456", Voto: "Sim" } },
            },
          ],
        },
      },
      "456",
      fonte,
    );
    expect(registros).toHaveLength(1);
    expect(registros[0].presenca).toBe("nao_informada");
  });

  it("lista explícita marca presença e ausência; item único como objeto funciona", () => {
    const registros = parseSenadoAgendaPresenca(
      {
        Agenda: {
          Reuniao: {
            CodigoReuniao: "9002",
            DataReuniao: "2026-12-11",
            ListaPresenca: { Parlamentar: { CodigoParlamentar: "456" } },
          },
        },
      },
      "456",
      fonte,
    );
    expect(registros[0].presenca).toBe("registrada");

    const ausencia = parseSenadoAgendaPresenca(
      [{ CodigoSessao: "9003", DataSessao: "2026-12-11", ListaAusencia: [{ CodigoSenador: "456" }] }],
      "456",
      fonte,
    );
    expect(ausencia[0].presenca).toBe("ausencia_registrada");
  });

  it("recusa fonte fora do domínio oficial", () => {
    expect(() => parseSenadoAgendaPresenca([], "456", "https://exemplo.com/presenca")).toThrow(/oficial/);
  });
});

describe("fetch Câmara paginado", () => {
  it("segue next apenas dentro do domínio oficial e sinaliza truncamento", async () => {
    const pagina = (next?: string) =>
      new Response(
        JSON.stringify({ dados: payloadCamara.dados.slice(0, 1), links: next ? [{ rel: "next", href: next }] : [] }),
        { status: 200, headers: { "content-type": "application/json" } },
      );
    const urls: string[] = [];
    const resultado = await fetchCamaraEventosDeputado("123", {}, async (url) => {
      urls.push(url);
      return urls.length === 1
        ? pagina("https://dadosabertos.camara.leg.br/api/v2/deputados/123/eventos?pagina=2")
        : pagina("https://evil.example/pagina=3");
    });
    expect(urls).toHaveLength(2);
    expect(resultado.paginasLidas).toBe(2);
    expect(resultado.truncado).toBe(false);
  });
});
