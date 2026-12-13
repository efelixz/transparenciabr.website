import { describe, expect, it } from "vitest";
import { estadoAlerta, listarAlertasClima, parseAlertaClima } from "./alertasClima";
import { montarCalendarioEleitoral, orientacaoLocalVotacao, parseEventoEleitoral } from "./calendarioEleitoral";
import { mascararTextoPublico, numeroCnjValido, resumirProcesso } from "./processoSimples";
import { parseBeneficio, triagemBeneficios } from "./beneficios";
import { filtrarConcursos, parseConcurso } from "./concursos";

// FIXTURES FICTÍCIAS: órgãos, valores e datas abaixo são exemplos de teste.
const fonteGov = { nome: "Órgão fictício", url: "https://www.gov.br/exemplo", tipo: "oficial" as const, coletadoEm: "2026-12-12" };
const fonteTse = { nome: "TSE fictício", url: "https://www.tse.jus.br/exemplo", tipo: "oficial" as const, coletadoEm: "2026-12-12" };
const fonteTribunal = { nome: "Tribunal fictício", url: "https://www.tjsp.jus.br/exemplo", tipo: "oficial" as const, coletadoEm: "2026-12-12" };

describe("item 11 — alertas chuva/enchente", () => {
  const base = {
    id: "a1", origem: "INMET (fixture)", tipoEvento: "Chuvas intensas", severidade: "laranja" as const,
    areaDescricao: "Região fictícia", ufs: ["SP"], municipioIbgeIds: [3550308],
    inicio: "2026-12-12T08:00:00-03:00", validadeAte: "2026-12-13T08:00:00-03:00",
    descricaoOficial: "Aviso fictício.", instrucoesOficiais: ["Evite áreas alagadas (fixture)."], fonte: fonteGov,
  };
  it("vigente dentro da validade, expirado rotulado e fora dos vigentes", () => {
    const alerta = parseAlertaClima(base);
    expect(estadoAlerta(alerta, "2026-12-12T12:00:00-03:00")).toBe("vigente");
    const depois = listarAlertasClima([alerta], { agora: "2026-12-14T12:00:00-03:00" });
    expect(depois.vigentes).toEqual([]);
    expect(depois.historicoExpirados[0].rotulo).toMatch(/Expirado/);
    expect(depois.aviso).toMatch(/não envia alertas/);
  });
  it("sem validade nunca é afirmado vigente; fonte não oficial é descartada", () => {
    const semValidade = parseAlertaClima({ ...base, validadeAte: null });
    expect(estadoAlerta(semValidade, "2026-12-12T12:00:00-03:00")).toBe("sem_validade_publicada");
    expect(semValidade.lacunas.join(" ")).toMatch(/validade não publicada/);
    expect(() => parseAlertaClima({ ...base, fonte: { ...fonteGov, tipo: "noticia", url: "https://example.com/x" } })).toThrow();
  });
  it("filtro por município e lacuna quando nada coletado", () => {
    const alerta = parseAlertaClima(base);
    expect(listarAlertasClima([alerta], { agora: "2026-12-12T12:00:00-03:00", municipioIbgeId: 3304557 }).vigentes).toEqual([]);
    expect(listarAlertasClima([], { agora: "2026-12-12T12:00:00-03:00" }).lacuna).toMatch(/não prova/);
  });
});

describe("item 12 — calendário eleitoral", () => {
  const evento = {
    id: "e1", titulo: "Prazo fictício", tipo: "prazo" as const, data: "2027-05-05",
    descricao: "Descrição fictícia.", documentosNecessarios: ["Documento oficial com foto (fixture)"], uf: null, fonte: fonteTse,
  };
  it("data só com fonte TSE/TRE; sem data vai para semDataConfirmada", () => {
    const calendario = montarCalendarioEleitoral(
      [parseEventoEleitoral(evento), parseEventoEleitoral({ ...evento, id: "e2", data: null })],
      { hoje: "2026-12-12", uf: "SP" },
    );
    expect(calendario.proximos).toHaveLength(1);
    expect(calendario.semDataConfirmada).toHaveLength(1);
    expect(calendario.semDataConfirmada[0].lacunas.join(" ")).toMatch(/não afirmamos prazo/);
    expect(() => parseEventoEleitoral({ ...evento, fonte: fonteGov })).toThrow();
  });
  it("orientação de local recusa título de eleitor e dado pessoal", () => {
    expect(() => orientacaoLocalVotacao({ tituloEleitor: "123456789012" })).toThrow(/Não coletamos dado pessoal/);
    const orientacao = orientacaoLocalVotacao({ uf: "SP", municipio: "Cidade Fictícia" });
    expect(orientacao.passos.join(" ")).toMatch(/e-Título/);
    expect(orientacao.lacuna).toMatch(/só a Justiça Eleitoral/);
  });
});

describe("item 13 — processo em linguagem simples", () => {
  const processo = {
    numeroProcesso: "0000001-68.2026.8.26.0100", tribunal: "TJ fictício", classeNome: "Classe fictícia",
    orgaoJulgadorNome: "Vara fictícia", dataAjuizamento: "2026-01-10", nivelSigilo: 0,
    partes: [
      { nome: "Maria Exemplo Fictícia", tipo: "autora", cpf: "123.456.789-09" },
      { nome: "Prefeito Fictício", tipo: "réu", figuraPublicaNoExercicio: true },
    ],
    movimentos: [
      { nome: "Conclusos para decisão", dataHora: "2026-12-01T10:00:00-03:00", complemento: "CPF 123.456.789-09 citado" },
      { nome: "Movimento desconhecido xyz", dataHora: "2026-11-01T10:00:00-03:00" },
    ],
    fonte: fonteTribunal,
  };
  it("valida número CNJ, mascara CPF e nome de parte particular", () => {
    expect(numeroCnjValido(processo.numeroProcesso)).toBe(true);
    expect(numeroCnjValido("0000001-00.2026.8.26.0100")).toBe(false);
    expect(mascararTextoPublico("cpf 123.456.789-09")).not.toContain("123");
    const resumo = resumirProcesso(processo);
    expect(resumo.partes[0].rotulo).toBe("M. E. F.");
    expect(resumo.partes[1].rotulo).toBe("Prefeito Fictício");
    expect(JSON.stringify(resumo)).not.toContain("123.456.789-09");
    expect(resumo.movimentos[0].textoSimples).toMatch(/com o juiz/);
    expect(resumo.movimentos[1].traduzidoPorRegra).toBe(false);
    expect(resumo.glossario.map((g) => g.termo)).toContain("conclusos");
  });
  it("segredo de justiça é lacuna total, sem vazar andamento nem partes", () => {
    const resumo = resumirProcesso({ ...processo, nivelSigilo: 1 });
    expect(resumo.segredoDeJustica).toBe(true);
    expect(resumo.movimentos).toEqual([]);
    expect(resumo.partes).toEqual([]);
    expect(resumo.lacuna).toMatch(/segredo de justiça/);
  });
});

describe("item 14 — benefícios sociais", () => {
  const beneficio = parseBeneficio({
    id: "b1", nome: "Benefício Fictício", orgao: "Órgão fictício",
    regraOficialResumo: "Regra fictícia citada da fonte oficial.",
    linkOficial: "https://www.gov.br/exemplo/inscricao",
    criterios: [
      { id: "c1", campo: "renda_familiar_faixa", descricao: "Renda familiar na faixa da regra", valoresAceitos: ["ate_meio_salario"] },
      { id: "c2", campo: "cadastro_unico", descricao: "Cadastro atualizado", valoresAceitos: [true] },
    ],
    fonte: fonteGov,
  });
  it("resultado sempre orientativo, nunca decide elegibilidade", () => {
    const compativel = triagemBeneficios([beneficio], { renda_familiar_faixa: "ate_meio_salario", cadastro_unico: true });
    expect(compativel.resultados[0].resultado).toBe("pode_ter_direito_confirme_no_orgao");
    expect(compativel.resultados[0].frase).toMatch(/pode ter direito, confirme no órgão/);
    expect(triagemBeneficios([beneficio], {}).resultados[0].resultado).toBe("informacao_insuficiente_confirme_no_orgao");
    expect(
      triagemBeneficios([beneficio], { renda_familiar_faixa: "acima", cadastro_unico: true }).resultados[0].resultado,
    ).toMatch(/confirme_no_orgao$/);
    expect(triagemBeneficios([], {}).lacuna).toBeTruthy();
  });
  it("recusa dado sensível e benefício sem link/regra oficial", () => {
    expect(() => triagemBeneficios([beneficio], { cpf: "123" })).toThrow(/dado sensível/);
    expect(() => parseBeneficio({ ...beneficio, linkOficial: "https://example.com/inscricao" })).toThrow();
  });
});

describe("item 15 — concursos/vagas públicas", () => {
  const aberto = parseConcurso({
    id: "c1", orgao: "Prefeitura Fictícia", cargo: "Cargo fictício", vagas: 2, salarioReais: 3000,
    escolaridade: "medio", cidadeNome: "Cidade Fictícia", uf: "SP", municipioIbgeId: 3550308,
    inscricaoInicio: "2026-12-01", inscricaoFim: "2026-12-31",
    linkEditalOficial: "https://www.gov.br/exemplo/edital", fonte: fonteGov,
  });
  const expirado = parseConcurso({
    id: "c2", orgao: "Órgão Fictício", cargo: "Cargo expirado fictício", vagas: null, salarioReais: null,
    escolaridade: "superior", cidadeNome: "Cidade Fictícia", uf: "SP", municipioIbgeId: 3550308,
    inscricaoInicio: "2026-01-01", inscricaoFim: "2026-02-01",
    linkEditalOficial: "https://www.gov.br/exemplo/edital2", fonte: fonteGov,
  });
  it("expirado rotulado e fora do padrão; salário ausente é lacuna, não zero", () => {
    const padrao = filtrarConcursos([aberto, expirado], { hoje: "2026-12-12" });
    expect(padrao.concursos.map((c) => c.id)).toEqual(["c1"]);
    expect(padrao.expiradosOcultos).toBe(1);
    const comExpirados = filtrarConcursos([aberto, expirado], { hoje: "2026-12-12", incluirExpirados: true });
    const exp = comExpirados.concursos.find((c) => c.id === "c2");
    expect(exp?.estado).toBe("expirado");
    expect(exp?.rotulo).toMatch(/Expirado/);
    expect(exp?.salarioReais).toBeNull();
    expect(exp?.lacunas.join(" ")).toMatch(/salário não publicado/);
  });
  it("filtro cidade/escolaridade e fonte não oficial recusada", () => {
    expect(filtrarConcursos([aberto], { hoje: "2026-12-12", escolaridade: "superior" }).concursos).toEqual([]);
    expect(filtrarConcursos([aberto], { hoje: "2026-12-12", cidadeNome: "cidade ficticia" }).concursos[0].correspondenciaCidade).toBe("nome");
    expect(() => parseConcurso({ ...aberto, fonte: { ...fonteGov, tipo: "noticia" } })).toThrow();
  });
});
