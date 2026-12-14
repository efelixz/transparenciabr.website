import { describe, expect, it, vi } from "vitest";
import type { ExecutiveOfficeRecord } from "../../postgres/executiveOffices";
import {
  PLANO_IMPORTACAO_INICIAL,
  executarImportacaoInicial,
  validarPlano,
} from "./orquestrador";
import {
  anosTseDoCiclo,
  executarPassoExecutivo,
  opcoesExecutivoPorCadencia,
  passosExecutivoAgendaveis,
} from "./executivoAutoSync";
import { avaliarCoberturaCargos, avaliarGovernadores } from "./cargosConfirmacao";
import { decidirVinculoTse, filtrarPatrimonioDoacoes } from "./vinculoTse";
import { resumirPresenca } from "./presenca";
import { ligarGastosAoPerfil } from "./gastosPerfil";
import { avaliarIdadeDados, ordenarPorIdade } from "./idadeDados";

function registro(parcial: Partial<ExecutiveOfficeRecord>): ExecutiveOfficeRecord {
  return {
    officeCode: "governador",
    officeTitle: "Governador",
    scope: "estadual",
    jurisdictionCode: "SP",
    jurisdictionName: "São Paulo",
    status: "eleito",
    isCurrent: false,
    startDate: null,
    endDate: null,
    electionYear: 2026,
    sourceName: "TSE · consulta_cand 2026",
    sourceUrl: "https://cdn.tse.jus.br/consulta_cand_2026.zip",
    sourceUpdatedAt: null,
    note: null,
    person: {
      displayName: "Pessoa Teste",
      fullName: "Pessoa Teste da Silva",
      partyAcronym: null,
      partyName: null,
      state: "SP",
      externalId: "123",
      source: "tse_consulta_cand_2026",
      sourceHouse: "tse",
      preferredSlug: "tse-2026-123-governador",
    },
    ...parcial,
  };
}

describe("item 1 · orquestrador da importação inicial", () => {
  it("plano padrão é válido e ordenado por dependência", () => {
    expect(validarPlano(PLANO_IMPORTACAO_INICIAL)).toEqual([]);
    const ids = PLANO_IMPORTACAO_INICIAL.map((e) => e.id);
    expect(ids.indexOf("migracao_schema")).toBeLessThan(ids.indexOf("federal_politicos"));
    expect(ids.indexOf("federal_politicos")).toBeLessThan(ids.indexOf("executivo_completo"));
  });

  it("dry-run só executa etapas com dry-run e não conclui etapa", async () => {
    const executivo = vi.fn(async () => ({ detalhe: "fontes conferidas" }));
    const relatorio = await executarImportacaoInicial({
      dryRun: true,
      executores: { executivo_completo: executivo, tse_bens_doacoes: async () => ({}) },
    });
    expect(executivo).toHaveBeenCalledWith({ dryRun: true });
    const porId = Object.fromEntries(relatorio.etapas.map((e) => [e.id, e.status]));
    expect(porId.migracao_schema).toBe("pulada_dry_run");
    expect(porId.executivo_completo).toBe("ok");
    expect(relatorio.estado.concluidas).toEqual([]);
  });

  it("retomada pula concluídas, falha bloqueia dependente e sem executor é lacuna", async () => {
    const relatorio = await executarImportacaoInicial({
      estadoAnterior: { concluidas: ["migracao_schema"], atualizadoEm: "2026-12-13T00:00:00Z" },
      executores: {
        federal_politicos: async () => {
          throw new Error("API da Câmara fora do ar");
        },
      },
    });
    const porId = Object.fromEntries(relatorio.etapas.map((e) => [e.id, e.status]));
    expect(porId.migracao_schema).toBe("pulada_ja_concluida");
    expect(porId.federal_politicos).toBe("erro");
    expect(porId.executivo_completo).toBe("bloqueada_dependencia");
    expect(relatorio.status).toBe("erro");
    expect(relatorio.estado.concluidas).toEqual(["migracao_schema"]);
  });

  it("sucesso entra no estado de retomada; etapa sem executor não finge ok", async () => {
    const relatorio = await executarImportacaoInicial({
      estadoAnterior: { concluidas: ["migracao_schema", "federal_politicos"], atualizadoEm: "x" },
      executores: { executivo_completo: async () => ({ contagens: { rowsRead: 10, rowsInserted: 0, rowsUpdated: 9, rowsRejected: 1 } }) },
    });
    expect(relatorio.estado.concluidas).toContain("executivo_completo");
    expect(relatorio.etapas.find((e) => e.id === "gastos_publicos")?.status).toBe("sem_executor");
    expect(relatorio.status).toBe("parcial");
  });
});

describe("item 2 · Executivo completo agendável", () => {
  it("cadências ampliam sem perder autoridades; TSE só na eleitoral", () => {
    expect(opcoesExecutivoPorCadencia("diaria", 2026)).toMatchObject({
      tseYears: [], autoridades: true, ministros: true, mesas: false,
    });
    expect(opcoesExecutivoPorCadencia("semanal", 2026)).toMatchObject({
      mesas: true, exPresidentes: true, tseYears: [],
    });
    expect(opcoesExecutivoPorCadencia("eleitoral", 2026).tseYears).toEqual([2026, 2022]);
    expect(anosTseDoCiclo(2027)).toEqual([2026, 2022]);
    expect(passosExecutivoAgendaveis(2026).map((p) => p.step)).toContain(
      "executive_offices_mesas_expresidentes",
    );
  });

  it("executor usa o importador injetado com as opções da cadência", async () => {
    const importar = vi.fn(async () => ({ totalRegistros: 42 }));
    const resultado = await executarPassoExecutivo("semanal", importar, 2026);
    expect(importar).toHaveBeenCalledWith(expect.objectContaining({ mesas: true }));
    expect(resultado.resumo).toEqual({ totalRegistros: 42 });
  });
});

describe("itens 3–5 · confirmação de cargos ou lacuna", () => {
  it("governador eleito sem fonte estadual fica eleito sem confirmação, nas 27 UFs", () => {
    const governadores = avaliarGovernadores([registro({})]);
    expect(governadores).toHaveLength(27);
    const sp = governadores.find((g) => g.jurisdicao === "SP")!;
    expect(sp.estado).toBe("eleito_sem_confirmacao_exercicio");
    expect(sp.pessoa).toBe("Pessoa Teste da Silva");
    expect(sp.lacuna?.codigo).toBe("governador_exercicio_nao_confirmado");
    expect(governadores.find((g) => g.jurisdicao === "AC")?.estado).toBe("lacuna_fonte");
  });

  it("exercício confirmado exige status em_exercicio de fonte atual", () => {
    const [sp] = avaliarGovernadores([
      registro({ status: "em_exercicio", isCurrent: true, sourceName: "Governo de SP · portal oficial" }),
    ]).filter((g) => g.jurisdicao === "SP");
    expect(sp.estado).toBe("confirmado");
    expect(sp.lacuna).toBeNull();
  });

  it("presidências e autoridades sem registro viram lacuna nomeada; duplicado é ambíguo", () => {
    const cobertura = avaliarCoberturaCargos([]);
    expect(cobertura.presidenciasCasas.every((c) => c.estado === "lacuna_fonte" && c.pessoa === null)).toBe(true);
    expect(cobertura.autoridadesTopo.map((c) => c.lacuna?.codigo)).toEqual([
      "presidencia_stf_sem_confirmacao",
      "pgr_sem_confirmacao",
      "presidencia_bcb_sem_confirmacao",
    ]);
    const duplicado = avaliarCoberturaCargos([
      registro({ officeCode: "presidente-camara", status: "em_exercicio", isCurrent: true }),
      registro({ officeCode: "presidente-camara", status: "em_exercicio", isCurrent: true }),
    ]);
    expect(duplicado.presidenciasCasas[0].estado).toBe("ambiguo");
    expect(duplicado.presidenciasCasas[0].pessoa).toBeNull();
  });
});

describe("itens 6–7 · vínculo federal→TSE e bloqueio", () => {
  const federal = { slug: "dep-teste", source: "camara", externalId: "999", nomeCivil: "Pessoa Teste da Silva" };
  const candidatura = { anoEleicao: 2026, sqCandidato: "123", nomeCivil: "Pessoa Teste da Silva" };

  it("nome civil idêntico NÃO vincula (homônimo bloqueado)", () => {
    const decisao = decidirVinculoTse(federal, candidatura);
    expect(decisao.vinculado).toBe(false);
    if (!decisao.vinculado) expect(decisao.lacuna.codigo).toBe("sem_vinculo_tse_verificado");
  });

  it("vincula por SQ_CANDIDATO da mesma eleição e por hash oficial", () => {
    expect(
      decidirVinculoTse(
        { slug: "x", source: "tse_consulta_cand_2026", externalId: "123" },
        candidatura,
      ),
    ).toMatchObject({ vinculado: true, metodo: "sq_candidato" });
    expect(
      decidirVinculoTse({ ...federal, cpfHash: "abc" }, { ...candidatura, cpfHash: "abc" }),
    ).toMatchObject({ vinculado: true, metodo: "cpf_hash_oficial" });
    expect(
      decidirVinculoTse({ ...federal, cpfHash: "abc" }, { ...candidatura, cpfHash: "xyz" })
        .vinculado,
    ).toBe(false);
  });

  it("revisão manual exige evidência oficial", () => {
    expect(
      decidirVinculoTse(federal, candidatura, {
        evidenciaUrl: "https://blog.exemplo.com/post",
        responsavel: "revisor",
        revisadoEm: "2026-12-13",
      }).vinculado,
    ).toBe(false);
    expect(
      decidirVinculoTse(federal, candidatura, {
        evidenciaUrl: "https://www.camara.leg.br/deputados/999",
        responsavel: "revisor",
        revisadoEm: "2026-12-13",
      }),
    ).toMatchObject({ vinculado: true, metodo: "revisao_manual_com_evidencia" });
  });

  it("sem vínculo, patrimônio/doações não são exibidos; com vínculo, só da eleição vinculada", () => {
    const registros = [
      { anoEleicao: 2026, sqCandidato: "123", dado: "bens-2026" },
      { anoEleicao: 2022, sqCandidato: "456", dado: "bens-2022" },
    ];
    const bloqueado = filtrarPatrimonioDoacoes(registros, decidirVinculoTse(federal, candidatura));
    expect(bloqueado.exibiveis).toEqual([]);
    expect(bloqueado.lacuna).not.toBeNull();

    const vinculado = filtrarPatrimonioDoacoes(
      registros,
      decidirVinculoTse({ slug: "x", source: "tse_consulta_cand_2026", externalId: "123" }, candidatura),
    );
    expect(vinculado.exibiveis).toEqual(["bens-2026"]);
    expect(vinculado.lacuna).toBeNull();
  });
});

describe("item 8 · presença oficial", () => {
  const presenca = (eventoId: string) => ({
    origem: "registro_oficial_presenca" as const,
    eventoId,
    data: "2026-12-01",
    fonteNome: "Câmara · eventosPresencaDeputados",
    fonteUrl: "https://dadosabertos.camara.leg.br",
  });

  it("voto nunca vira presença e percentual exige denominador oficial", () => {
    const resumo = resumirPresenca([
      presenca("1"),
      presenca("1"), // duplicado conta uma vez
      presenca("2"),
      { origem: "voto", eventoId: "v1", data: "2026-12-01", fonteNome: "Câmara · votações", fonteUrl: "https://dadosabertos.camara.leg.br" },
    ]);
    expect(resumo.presencasRegistradas).toBe(2);
    expect(resumo.votosRecusadosComoPresenca).toBe(1);
    expect(resumo.percentualPresenca).toBeNull();
    expect(resumo.ausenciasRegistradas).toBeNull();
    expect(resumo.lacunas.map((l) => l.codigo)).toContain("sem_denominador_oficial_presenca");
  });

  it("com denominador oficial calcula percentual; denominador impossível é recusado", () => {
    const denominador = {
      sessoesElegiveis: 4,
      periodoInicio: "2026-01-01",
      periodoFim: "2026-12-31",
      fonteNome: "Câmara · sessões do plenário",
      fonteUrl: "https://dadosabertos.camara.leg.br",
    };
    expect(resumirPresenca([presenca("1"), presenca("2"), presenca("3")], denominador).percentualPresenca).toBe(75);
    expect(
      resumirPresenca([presenca("1"), presenca("2")], { ...denominador, sessoesElegiveis: 1 })
        .percentualPresenca,
    ).toBeNull();
  });
});

describe("item 9 · gastos ligados ao perfil", () => {
  const perfil = {
    slug: "pessoa-teste",
    personName: "Pessoa Teste",
    roleNote: null,
    records: [
      {
        category: "remuneracao" as const, isStructure: false, amountCents: 100_000,
        period: "2026-11", payerOrganization: "Câmara", description: "Subsídio",
        sourceName: "Câmara · transparência", sourceUrl: "https://www.camara.leg.br/transparencia",
        collectedAt: "2026-12-10", limitation: null, recordCount: 1,
      },
      {
        category: "estrutura_gabinete" as const, isStructure: true, amountCents: 900_000,
        period: "2026-11", payerOrganization: "Presidência", description: "Equipe",
        sourceName: "Portal da Transparência", sourceUrl: "https://portaldatransparencia.gov.br",
        collectedAt: "2026-12-01", limitation: null, recordCount: 5,
      },
    ],
    gaps: [],
    press: [],
    pressIndependentOrigins: 0,
    collectedAt: "2026-12-10",
    methodologyNote: "Categorias nunca somadas.",
  };

  it("separa pessoal de estrutura, sem total geral, com idade por fonte", () => {
    const visao = ligarGastosAoPerfil(perfil, new Date("2026-12-13T12:00:00Z"));
    expect(visao.slug).toBe("pessoa-teste");
    expect(visao.pessoais.map((c) => c.categoria)).toEqual(["remuneracao"]);
    expect(visao.estrutura.map((c) => c.categoria)).toEqual(["estrutura_gabinete"]);
    expect(visao.estrutura[0].estrutura).toBe(true);
    expect("totalGeral" in visao).toBe(false);
    expect(visao.idadePorFonte).toHaveLength(2);
  });

  it("registro sem fonte oficial é rejeitado", () => {
    const invalido = {
      ...perfil,
      records: [{ ...perfil.records[0], sourceUrl: "https://blog.exemplo.com" }],
    };
    expect(() => ligarGastosAoPerfil(invalido)).toThrow(/fonte não é URL oficial/);
  });
});

describe("item 10 · idade dos dados por fonte", () => {
  const agora = new Date("2026-12-13T12:00:00Z");

  it("classifica atual/envelhecendo/desatualizado pela cadência", () => {
    expect(avaliarIdadeDados({ fonte: "Planalto", coletadoEm: "2026-12-13" }, agora))
      .toMatchObject({ estado: "atual", idadeDias: 0, rotulo: "coletado hoje" });
    expect(avaliarIdadeDados({ fonte: "Planalto", coletadoEm: "2026-12-11" }, agora).estado)
      .toBe("envelhecendo");
    const velho = avaliarIdadeDados({ fonte: "Planalto", coletadoEm: "2026-11-01" }, agora);
    expect(velho.estado).toBe("desatualizado");
    expect(velho.lacuna?.codigo).toBe("dado_desatualizado");
  });

  it("sem data é lacuna nomeada, nunca 'hoje'; data futura é inválida", () => {
    expect(avaliarIdadeDados({ fonte: "STF", coletadoEm: null }, agora)).toMatchObject({
      estado: "sem_data_coleta", idadeDias: null,
    });
    expect(avaliarIdadeDados({ fonte: "STF", coletadoEm: "2027-01-01" }, agora).estado)
      .toBe("data_invalida");
  });

  it("ordena pior caso primeiro", () => {
    const ordenado = ordenarPorIdade([
      avaliarIdadeDados({ fonte: "nova", coletadoEm: "2026-12-13" }, agora),
      avaliarIdadeDados({ fonte: "sem data", coletadoEm: null }, agora),
      avaliarIdadeDados({ fonte: "velha", coletadoEm: "2026-12-01" }, agora),
    ]);
    expect(ordenado.map((f) => f.fonte)).toEqual(["sem data", "velha", "nova"]);
  });
});
