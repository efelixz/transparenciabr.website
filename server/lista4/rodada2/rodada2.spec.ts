import { describe, expect, it } from "vitest";
import { montarFicha30s } from "./ficha30s";
import { avaliarPatrimonio } from "./patrimonio";
import { montarRedeFinanciamento } from "./quemFinancia";
import { avaliarPresenca } from "./presenca";
import { avaliarVotacao, avaliarVotosDecisivos } from "./votoDecisivo";

// Fixtures sintéticas rotuladas — não são dados reais de ninguém.
const FONTE = { nome: "Órgão oficial de teste", url: "https://www.gov.br/teste", coletadoEm: "2026-12-12" };
const TSE = { nome: "TSE — DivulgaCandContas (teste)", url: "https://divulgacandcontas.tse.jus.br/teste", coletadoEm: "2026-12-12" };
const campo = (valor: string) => ({ valor, fonte: FONTE });

describe("6 · ficha em 30 segundos", () => {
  it("essencial com fonte ao lado de lacunas visíveis; indicador sem fonte não aparece como dado", () => {
    const f = montarFicha30s({
      politicoId: "p1", nome: campo("Pessoa de Teste"), cargoAtual: campo("Deputada Federal"),
      partido: campo("ABC"), uf: campo("SP"),
      indicadoresEsperados: [
        { chave: "presenca", rotulo: "Presença" }, { chave: "gastos", rotulo: "Gastos" },
        { chave: "votos", rotulo: "Votos" }],
      indicadores: [
        { chave: "presenca", valor: 92, unidade: "%", periodo: "2025", fonte: FONTE },
        { chave: "gastos", valor: 123456 }, // sem fonte: lacuna, nunca exibido
      ],
    });
    expect(f.status).toBe("parcial");
    expect(f.campos.find((c) => c.chave === "cargoAtual")).toMatchObject({ status: "disponivel", valor: "Deputada Federal" });
    // mandato ausente continua na ficha como lacuna nomeada
    expect(f.lacunas.map((l) => l.chave)).toEqual(expect.arrayContaining(["mandatoInicio", "mandatoFim", "gastos", "votos"]));
    expect(f.indicadores.find((i) => i.chave === "gastos")?.status).toBe("lacuna");
    expect(JSON.stringify(f)).not.toContain("123456");
    expect(f.cobertura.percentual).toBeGreaterThan(0);
    expect(f.cobertura.percentual).toBeLessThan(100);
  });

  it("sem nada carregado: sem-dado com todas as lacunas, cobertura 0 declarada", () => {
    const f = montarFicha30s({ politicoId: "p2" });
    expect(f.status).toBe("sem-dado");
    expect(f.disponiveis).toEqual([]);
    expect(f.lacunas).toHaveLength(6);
    expect(f.cobertura).toMatchObject({ disponiveis: 0, total: 6, percentual: 0 });
  });
});

describe("7 · patrimônio entre mandatos", () => {
  const declaracoes = [
    { anoEleicao: 2018, totalDeclarado: 500_000, fonte: TSE },
    { anoEleicao: 2022, totalDeclarado: 800_000, fonte: TSE },
  ];
  it("sem vínculo TSE verificado: bloqueado, lacuna total, nenhuma variação", () => {
    for (const vinculoTse of [undefined, null, { verificado: false, fonte: TSE },
                              { verificado: true }, { verificado: true, fonte: { ...TSE, url: "https://exemplo.com/x" } }]) {
      const r = avaliarPatrimonio({ politicoId: "p1", vinculoTse, declaracoes });
      expect(r.status).toBe("bloqueado-sem-vinculo-tse");
      expect(r.variacoes).toEqual([]);
      expect(r.declaracoes).toEqual([]);
      expect(r.lacuna?.motivo).toMatch(/Lacuna total/);
    }
  });

  it("com vínculo: variação nominal declarada + limitação; correção só com índice oficial do período exato", () => {
    const base = { politicoId: "p1", declaracoes,
      vinculoTse: { verificado: true, metodo: "id de candidatura conferido", fonte: TSE } };
    const semIndice = avaliarPatrimonio(base);
    expect(semIndice.status).toBe("ok");
    expect(semIndice.variacoes[0]).toMatchObject({
      deAno: 2018, ateAno: 2022, variacaoNominal: 300_000, variacaoPercentualNominal: 60,
      correcao: null });
    expect(semIndice.variacoes[0].correcaoMotivo).toMatch(/não estimamos o índice/);
    expect(semIndice.limitacoes.join(" ")).toMatch(/declarados pelo próprio candidato/);

    const comIndice = avaliarPatrimonio({ ...base,
      indiceCorrecao: { nome: "IPCA (teste)", fatorAcumulado: 1.25, deAno: 2018, ateAno: 2022, fonte: FONTE } });
    expect(comIndice.variacoes[0].correcao).toMatchObject({
      totalInicialCorrigido: 625_000, variacaoCorrigida: 175_000 });
    expect(comIndice.variacoes[0].correcao?.rotulo).toMatch(/Estimativa corrigida/);

    // índice de outro período não é aplicado
    const outroPeriodo = avaliarPatrimonio({ ...base,
      indiceCorrecao: { nome: "IPCA (teste)", fatorAcumulado: 1.25, deAno: 2019, ateAno: 2022, fonte: FONTE } });
    expect(outroPeriodo.variacoes[0].correcao).toBeNull();
  });

  it("uma declaração só = sem comparação; base zero = percentual null; documento nunca sai", () => {
    const vinculoTse = { verificado: true, fonte: TSE };
    expect(avaliarPatrimonio({ politicoId: "p1", vinculoTse,
      declaracoes: [declaracoes[0]] }).status).toBe("sem-comparacao");
    const zero = avaliarPatrimonio({ politicoId: "p1", vinculoTse, declaracoes: [
      { anoEleicao: 2018, totalDeclarado: 0, fonte: TSE },
      { anoEleicao: 2022, totalDeclarado: 10_000, fonte: TSE }] });
    expect(zero.variacoes[0].variacaoPercentualNominal).toBeNull();
    const comDoc = avaliarPatrimonio({ politicoId: "p1",
      vinculoTse: { ...vinculoTse, cpf: "123.456.789-00" } as never, declaracoes });
    expect(JSON.stringify(comDoc)).not.toContain("123.456.789");
  });
});

describe("8 · quem financia quem", () => {
  const doacoes = [
    { doadorNome: "Maria Teste", doadorTipo: "PF" as const, candidatoNome: "Candidata Teste",
      candidatoId: "c1", valor: 10_000, ano: 2022, fonte: TSE, doadorCpf: "123.456.789-00" },
    { doadorNome: "Empresa Teste LTDA", doadorTipo: "PJ" as const, candidatoNome: "Candidata Teste",
      candidatoId: "c1", valor: 50_000, ano: 2022, fonte: TSE, doadorCnpj: "12.345.678/0001-90" },
    { doadorNome: "Sem Fonte", doadorTipo: "PF" as const, candidatoNome: "Candidata Teste",
      candidatoId: "c1", valor: 999, ano: 2022 },
    { doadorNome: "123.456.789-00", doadorTipo: "PF" as const, candidatoNome: "Candidata Teste",
      candidatoId: "c1", valor: 777, ano: 2022, fonte: TSE },
  ];
  it("rede só documentada, PF/PJ separados, sem documento exposto, com aviso de não-acusação", () => {
    const r = montarRedeFinanciamento(doacoes);
    expect(r.status).toBe("ok");
    expect(r.arestas).toHaveLength(2);
    expect(r.totais).toEqual({ PF: 10_000, PJ: 50_000, geral: 60_000, arestas: 2 });
    expect(r.doadoresPF.map((d) => d.nome)).toEqual(["Maria Teste"]);
    expect(r.doadoresPJ.map((d) => d.nome)).toEqual(["Empresa Teste LTDA"]);
    expect(r.rejeitadas.quantidade).toBe(2);
    expect(r.aviso).toMatch(/não é acusação/);
    const json = JSON.stringify(r);
    expect(json).not.toContain("123.456.789");
    expect(json).not.toContain("12.345.678");
  });

  it("sem doação documentada: sem-dado com lacuna (não prova ausência de financiamento)", () => {
    const r = montarRedeFinanciamento([]);
    expect(r.status).toBe("sem-dado");
    expect(r.lacuna?.motivo).toMatch(/não prova de que não houve financiamento/);
    expect(r.aviso).toMatch(/não é acusação/);
  });
});

describe("9 · presença real por sessão", () => {
  const sessoes = [
    { data: "2026-02-03", sessaoId: "s1", situacao: "presente" as const, fonte: FONTE },
    { data: "2026-02-04", sessaoId: "s2", situacao: "presente" as const, fonte: FONTE },
    { data: "2026-02-05", sessaoId: "s3", situacao: "ausencia-justificada" as const, fonte: FONTE },
    { data: "2026-02-06", sessaoId: "s4", situacao: "ausente" as const, fonte: FONTE },
  ];
  it("sem denominador oficial: contagens sim, percentual null declarado", () => {
    const r = avaliarPresenca({ politicoId: "p1", casa: "Câmara (teste)", sessoes });
    expect(r.contagens).toMatchObject({ presente: 2, ausente: 1, "ausencia-justificada": 1 });
    expect(r.percentualPresenca).toBeNull();
    expect(r.percentualMotivo).toMatch(/Sem denominador oficial/);
  });

  it("com denominador oficial e lista completa: percentual pela fórmula declarada", () => {
    const r = avaliarPresenca({ politicoId: "p1", sessoes,
      denominadorOficial: { totalSessoes: 4, listaCompleta: true, fonte: FONTE } });
    expect(r.percentualPresenca).toBe(50);
    // lista incompleta ou denominador inconsistente volta a null
    expect(avaliarPresenca({ politicoId: "p1", sessoes,
      denominadorOficial: { totalSessoes: 4, listaCompleta: false, fonte: FONTE } }).percentualPresenca).toBeNull();
    expect(avaliarPresenca({ politicoId: "p1", sessoes,
      denominadorOficial: { totalSessoes: 10, listaCompleta: true, fonte: FONTE } }).percentualPresenca).toBeNull();
  });

  it("presença nunca inferida de voto: só votos = sem-dado e percentual null", () => {
    const r = avaliarPresenca({ politicoId: "p1", votos: [{ data: "2026-02-03", voto: "sim" }] });
    expect(r.status).toBe("sem-dado");
    expect(r.percentualPresenca).toBeNull();
    expect(r.lacuna?.motivo).toMatch(/nunca é inferida de voto/);
  });
});

describe("10 · voto decisivo", () => {
  const votacao = (extra: object) => ({
    id: "v1", titulo: "Matéria de teste", data: "2026-03-10",
    placar: { sim: 257, nao: 256 }, votoParlamentar: "sim" as const,
    regraMaioria: { tipo: "simples" as const, empate: "rejeita" as const }, fonte: FONTE, ...extra });

  it("decisivo só com placar oficial + regra: remover o voto muda o resultado", () => {
    const r = avaliarVotacao(votacao({}));
    expect(r.decisivo).toBe(true);
    expect(r.placarSemOVoto).toEqual({ sim: 256, nao: 256 });
    expect(r.formula).toMatch(/257 sim × 256 não/);
    // voto 'não' que segura o empate/rejeição também é decisivo:
    // 256×256 rejeita (empate declarado); sem o 'não', 256×255 aprova.
    expect(avaliarVotacao(votacao({ placar: { sim: 256, nao: 256 },
      votoParlamentar: "nao" })).decisivo).toBe(true);
    // já 256×257 sem o 'não' vira 256×256, que também rejeita: não decisivo.
    expect(avaliarVotacao(votacao({ placar: { sim: 256, nao: 257 },
      votoParlamentar: "nao" })).decisivo).toBe(false);
  });

  it("não-decisivo: placar folgado, abstenção e ausência com regra conhecida", () => {
    expect(avaliarVotacao(votacao({ placar: { sim: 400, nao: 100 } })).decisivo).toBe(false);
    expect(avaliarVotacao(votacao({ votoParlamentar: "abstencao" })).decisivo).toBe(false);
    expect(avaliarVotacao(votacao({ votoParlamentar: "ausente" })).decisivo).toBe(false);
  });

  it("sem regra conhecida ou sem fonte: indeterminado (null), nunca afirma", () => {
    for (const extra of [{ regraMaioria: null }, { regraMaioria: undefined },
                         { fonte: undefined },
                         { regraMaioria: { tipo: "absoluta" } },
                         { regraMaioria: { tipo: "simples" } }, // empate sem desempate
                         { resultadoOficial: "rejeitado" }]) {
      const r = avaliarVotacao(votacao(extra));
      expect(r.decisivo).toBeNull();
      expect(r.status).toBe("indeterminado");
    }
  });

  it("maioria absoluta e qualificada pela fórmula; resumo separa indeterminadas", () => {
    // 513 membros: absoluta = 257. Sim=257 com o voto, 256 sem => decisivo.
    expect(avaliarVotacao(votacao({
      regraMaioria: { tipo: "absoluta", totalMembros: 513 } })).decisivo).toBe(true);
    expect(avaliarVotacao(votacao({ placar: { sim: 300, nao: 200 },
      regraMaioria: { tipo: "absoluta", totalMembros: 513 } })).decisivo).toBe(false);
    // 3/5 de 513 = 308 (ceil 307,8): sim=308 decisivo, sim=320 não.
    const qual = { tipo: "qualificada" as const, fracaoNumerador: 3, fracaoDenominador: 5,
                   base: "membros" as const, totalMembros: 513 };
    expect(avaliarVotacao(votacao({ placar: { sim: 308, nao: 200 }, regraMaioria: qual })).decisivo).toBe(true);
    expect(avaliarVotacao(votacao({ placar: { sim: 320, nao: 180 }, regraMaioria: qual })).decisivo).toBe(false);

    const r = avaliarVotosDecisivos("p1", [votacao({}), votacao({ id: "v2", regraMaioria: null })]);
    expect(r.resumo).toEqual({ votacoes: 2, decisivas: 1, naoDecisivas: 0, indeterminadas: 1 });
    expect(avaliarVotosDecisivos("p1", []).lacuna?.motivo).toMatch(/lacuna, não ausência/);
  });
});
