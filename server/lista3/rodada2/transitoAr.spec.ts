import { describe, expect, it } from "vitest";
import { consultarTransitoCidade, estimarTempoDeslocamento, parseTransitoCsv,
         type PromessaMobilidade, type RegistroTransito } from "./transito";
import { consultarQualidadeAr, parseQualidadeArCsv, type RegistroQualidadeAr } from "./qualidadeAr";

// Fixtures sintéticas rotuladas (não são dado real de cidade/estação).
const FONTE_OFICIAL = { nome: "Órgão de teste", url: "https://www.gov.br/teste",
  coletadoEm: "2026-12-12", natureza: "oficial" as const };

describe("item 9 · trânsito/deslocamento", () => {
  it("tempo estimado com premissas visíveis: 60+60 min, 22 dias, 12 meses = 528h/ano", () => {
    const r = estimarTempoDeslocamento({ minutosIda: 60, minutosVolta: 60,
      minutosDiaAlternativo: 60, valorHora: 25 });
    expect(r.status).toBe("estimativa");
    expect(r.horasMes).toBe(44);
    expect(r.horasAno).toBe(528);
    expect(r.dias24hAno).toBe(22);
    expect(r.diasUteis8hAno).toBe(66);
    expect(r.custoOportunidadeAno).toBe(528 * 25);
    expect(r.cenarioAlternativo?.horasEconomizadasAno).toBe(264);
    expect(r.premissas.join(" ")).toMatch(/22 dias úteis\/mês × 12 meses/);
    expect(r.aviso).toMatch(/não é medição do trânsito/);
  });

  it("premissas editáveis mudam a conta e aparecem na resposta", () => {
    const r = estimarTempoDeslocamento({ minutosIda: 30, minutosVolta: 30, diasUteisMes: 20, mesesAno: 11 });
    expect(r.horasAno).toBe(220);
    expect(r.premissas.join(" ")).toMatch(/20 dias úteis\/mês × 11 meses/);
    expect(r.custoOportunidadeAno).toBeNull();
    expect(() => estimarTempoDeslocamento({ minutosIda: 0, minutosVolta: 0 })).toThrow(/maior que zero/);
  });

  it("dado/promessa só oficiais: não-oficial cai, cidade sem dado = lacuna", () => {
    const registro: RegistroTransito = { municipioNome: "Cidade Exemplo", uf: "SP",
      indicador: "Velocidade média", valor: 22, unidade: "km/h",
      dataReferencia: "2026-11-01", fonte: FONTE_OFICIAL };
    const promessa: PromessaMobilidade = { titulo: "Corredor de ônibus (fixture)", orgao: "Prefeitura de teste",
      municipioNome: "Cidade Exemplo", uf: "SP", prazoDeclarado: "2027", statusDeclarado: null,
      fonte: FONTE_OFICIAL };
    const promessaSemFonte = { ...promessa, titulo: "Boato",
      fonte: { ...FONTE_OFICIAL, url: "https://noticia.exemplo.com/x" } };
    const r = consultarTransitoCidade([registro], [promessa, promessaSemFonte],
      { municipioNome: "Cidade Exemplo", uf: "SP" });
    expect(r.status).toBe("ok");
    expect(r.promessas).toHaveLength(1);
    const vazio = consultarTransitoCidade([], [], { municipioNome: "Outra", uf: "RJ" });
    expect(vazio.status).toBe("sem-dado-oficial");
    expect(vazio.lacunas).toHaveLength(2);
    expect(vazio.lacunas[0].motivo).toMatch(/Não usamos número de aplicativo/);
  });

  it("parser CSV de trânsito exige fonte oficial e colunas do formato", () => {
    const csv = "municipio;uf;indicador;valor;unidade;data_referencia\n" +
      "Cidade Exemplo;SP;Velocidade média;22,5;km/h;2026-11-01";
    expect(parseTransitoCsv(csv, FONTE_OFICIAL).registros[0].valor).toBe(22.5);
    const naoOficial = { ...FONTE_OFICIAL, url: "https://app.exemplo.com/dados" };
    expect(parseTransitoCsv(csv, naoOficial).descartadas).toBe(1);
    expect(() => parseTransitoCsv("a;b\n1;2", FONTE_OFICIAL)).toThrow(/sem coluna/);
  });
});

describe("item 10 · qualidade do ar (oficial, por estação, com data/hora)", () => {
  const agora = new Date("2026-12-13T12:00:00-03:00");
  const reg = (p: Partial<RegistroQualidadeAr>): RegistroQualidadeAr => ({
    municipioNome: "Cidade Exemplo", uf: "SP", estacaoNome: "Estação Centro",
    medidoEm: "2026-12-13T09:00:00-03:00", indice: 42, classificacao: "Boa",
    orientacao: null, poluenteDominante: "MP10", fonte: FONTE_OFICIAL, ...p });

  it("dado atual: índice/classificação da fonte, idade calculada, sem média entre estações", () => {
    const r = consultarQualidadeAr(
      [reg({}), reg({ estacaoNome: "Estação Norte", indice: 88, classificacao: "Moderada",
                      medidoEm: "2026-12-13T11:00:00-03:00" }),
       reg({ medidoEm: "2026-12-13T06:00:00-03:00", indice: 99 })], // antiga da mesma estação: ignorada
      { municipioNome: "Cidade Exemplo", uf: "SP", agora });
    expect(r.status).toBe("ok");
    expect(r.estacoesAtuais).toHaveLength(2);
    expect(r.estacoesAtuais.find((e) => e.estacaoNome === "Estação Centro")?.indice).toBe(42);
    expect(r.estacoesAtuais.find((e) => e.estacaoNome === "Estação Centro")?.idadeHoras).toBe(3);
    expect(r.nota).toMatch(/não classifica o ar/);
  });

  it("sem estação = lacuna explícita, índice nunca zero", () => {
    const r = consultarQualidadeAr([], { municipioNome: "Cidade Exemplo", uf: "SP", agora });
    expect(r.status).toBe("sem-estacao");
    expect(r.estacoesAtuais).toEqual([]);
    expect(r.ultimoConhecido).toBeNull();
    expect(r.lacunas[0].motivo).toMatch(/não é ar limpo nem índice zero/);
    expect(JSON.stringify(r)).not.toMatch(/"indice":0/);
  });

  it("dado velho não vira atual: desatualizado com último conhecido rotulado", () => {
    const r = consultarQualidadeAr([reg({ medidoEm: "2026-12-10T09:00:00-03:00" })],
      { municipioNome: "Cidade Exemplo", uf: "SP", agora });
    expect(r.status).toBe("desatualizado");
    expect(r.estacoesAtuais).toEqual([]);
    expect(r.ultimoConhecido?.medidoEm).toBe("2026-12-10T09:00:00-03:00");
    expect(r.lacunas[0].motivo).toMatch(/acima do limite de 24h/);
  });

  it("sem classificação da fonte, fonte não oficial ou medição futura: descartado", () => {
    for (const mau of [reg({ classificacao: " " }),
                       reg({ fonte: { ...FONTE_OFICIAL, url: "https://app.exemplo.com/ar" } }),
                       reg({ medidoEm: "2026-12-14T09:00:00-03:00" })]) {
      const r = consultarQualidadeAr([mau], { municipioNome: "Cidade Exemplo", uf: "SP", agora });
      expect(r.status).toBe("sem-estacao");
    }
  });

  it("parser CSV: orientação/poluente opcionais, linha inválida descartada", () => {
    const csv = ["municipio;uf;estacao;medido_em;indice;classificacao;orientacao;poluente",
      "Cidade Exemplo;SP;Estação Centro;2026-12-13T09:00:00-03:00;42;Boa;;MP10",
      "Cidade Exemplo;SP;Estação X;ontem;10;Boa;;"].join("\n");
    const { registros, descartadas } = parseQualidadeArCsv(csv, FONTE_OFICIAL);
    expect(registros).toHaveLength(1);
    expect(registros[0].orientacao).toBeNull();
    expect(descartadas).toBe(1);
    expect(() => parseQualidadeArCsv("a;b\n1;2", FONTE_OFICIAL)).toThrow(/sem coluna/);
  });
});
