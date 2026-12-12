import { describe, expect, it } from "vitest";
import express from "express";
import type { AddressInfo } from "node:net";
import { avaliarDiscursoVoto, type PosicaoDocumentada, type VotoNominalDocumentado } from "./discursoVoto";
import { avaliarPrazo, transicionarStatus, type Promessa } from "./promessas";
import { coletarParlamentaresSapl, inventarioAssembleiasEstaduais, parseParlamentaresSapl, resumoCobertura } from "./casasLegislativas";
import { custoPorHabitanteMunicipio, montarPayloadMunicipio } from "./municipio";
import { createRodada2Router } from "./routes";

// FIXTURES FICTÍCIAS: político, promessa, voto e município abaixo não existem;
// servem só para testar as guardas. Nenhum fato real é afirmado aqui.
const fonteOficial = { nome: "Fonte oficial fictícia", url: "https://example.gov.br/ficticio", tipo: "oficial" as const, coletadoEm: "2026-01-10" };
const fonteNoticia = { nome: "Jornal fictício", url: "https://example.com/noticia", tipo: "noticia" as const, coletadoEm: "2026-01-10" };

const posicao: PosicaoDocumentada = {
  id: "pos-1", politicoSlug: "politico-ficticio", tema: "Tema fictício",
  texto: "Sou favorável (citação fictícia).", sentido: "favoravel", data: "2025-03-01", fonte: fonteOficial,
};
const voto: VotoNominalDocumentado = {
  id: "voto-1", politicoSlug: "politico-ficticio", casa: "Casa fictícia",
  materia: { tipo: "PL", numero: "1", ano: 2025 }, dataVotacao: "2025-06-01",
  voto: "NAO", votoRotuloBruto: "Não", fonte: fonteOficial,
};
const contexto = { revisor: "Revisora Fictícia", revisadoEm: "2025-06-02", textoMateriaMudou: false, votoProcedimental: false };

describe("item 6 — discurso × voto: guardas", () => {
  it("sem os dois lados documentados não há leitura", () => {
    expect(avaliarDiscursoVoto({ posicao }).estado).toBe("sem_dois_lados");
    expect(avaliarDiscursoVoto({ voto }).estado).toBe("sem_dois_lados");
    expect(avaliarDiscursoVoto({ posicao: { ...posicao, fonte: { ...fonteOficial, url: "" } }, voto }).estado).toBe("sem_dois_lados");
  });

  it("posição favorável + voto Não NÃO gera rótulo automático de incoerência", () => {
    const resultado = avaliarDiscursoVoto({ posicao, voto });
    expect(resultado.estado).toBe("aguardando_contexto");
    expect(resultado.rotuloAutomatico).toBeNull();
    expect(resultado.leitura).toBeNull();
    expect(JSON.stringify(resultado)).not.toMatch(/incoerent/i);
  });

  it("notícia não sustenta voto nominal; políticos diferentes bloqueiam", () => {
    expect(avaliarDiscursoVoto({ posicao, voto: { ...voto, fonte: fonteNoticia } }).estado).toBe("sem_dois_lados");
    expect(avaliarDiscursoVoto({ posicao, voto: { ...voto, politicoSlug: "outro-ficticio" } }).estado).toBe("sem_dois_lados");
  });

  it("abstenção e posição condicional não admitem leitura binária", () => {
    expect(avaliarDiscursoVoto({ posicao, voto: { ...voto, voto: "ABSTENCAO", votoRotuloBruto: "Abstenção" }, contexto }).estado).toBe("aguardando_contexto");
    expect(avaliarDiscursoVoto({ posicao: { ...posicao, sentido: "condicional" }, voto, contexto }).estado).toBe("aguardando_contexto");
  });

  it("com contexto revisado, leitura só existe assinada pelo revisor", () => {
    expect(avaliarDiscursoVoto({ posicao, voto, contexto }).estado).toBe("pronto_para_leitura_humana");
    const registrada = avaliarDiscursoVoto({ posicao, voto, contexto, leituraEditorial: "divergente" });
    expect(registrada.estado).toBe("leitura_registrada");
    expect(registrada.leitura).toEqual({ valor: "divergente", revisor: "Revisora Fictícia", revisadoEm: "2025-06-02" });
    expect(registrada.rotuloAutomatico).toBeNull();
  });
});

const promessa: Promessa = {
  id: "prom-1", politicoSlug: "politico-ficticio", texto: "Promessa fictícia de teste.",
  tema: "Tema fictício", feitaEm: "2025-01-15", fonte: fonteOficial,
  prazo: { tipo: "data", dataLimite: "2025-12-31", descricao: "Até o fim de 2025 (fictício)" },
  status: "registrada", historico: [],
};
const contraditorioBuscado = { resultado: "sem_resposta_ate_data" as const, buscadoEm: "2026-01-05" };

describe("item 7 — tracker de promessas: status só muda com evidência", () => {
  it("sem evidência, status não muda", () => {
    const r = transicionarStatus(promessa, { para: "cumprida", em: "2026-01-06", revisor: "Revisora", evidencias: [], contraditorio: contraditorioBuscado });
    expect(r.ok).toBe(false);
    expect(r.promessa).toBeNull();
  });

  it("notícia sozinha não cumpre; entrega oficial + contraditório cumpre e registra histórico", () => {
    const soNoticia = transicionarStatus(promessa, {
      para: "cumprida", em: "2026-01-06", revisor: "Revisora",
      evidencias: [{ descricao: "Matéria fictícia", tipo: "noticia", data: "2026-01-02", fonte: fonteNoticia }],
      contraditorio: contraditorioBuscado,
    });
    expect(soNoticia.ok).toBe(false);

    const comEntrega = transicionarStatus(promessa, {
      para: "cumprida", em: "2026-01-06", revisor: "Revisora",
      evidencias: [{ descricao: "Entrega oficial fictícia", tipo: "entrega_oficial", data: "2025-12-20", fonte: fonteOficial }],
      contraditorio: contraditorioBuscado,
    });
    expect(comEntrega.ok).toBe(true);
    expect(comEntrega.promessa?.status).toBe("cumprida");
    expect(comEntrega.promessa?.historico).toHaveLength(1);
    expect(promessa.status).toBe("registrada"); // imutável
  });

  it("status terminal sem contraditório buscado é bloqueado", () => {
    const r = transicionarStatus(promessa, {
      para: "cumprida", em: "2026-01-06", revisor: "Revisora",
      evidencias: [{ descricao: "Entrega oficial fictícia", tipo: "entrega_oficial", data: "2025-12-20", fonte: fonteOficial }],
      contraditorio: { resultado: "nao_buscado" },
    });
    expect(r.ok).toBe(false);
    expect(r.erros.join(" ")).toMatch(/contraditório/);
  });

  it("não cumprida exige prazo vencido; sem prazo com data nunca vence por tempo", () => {
    const antes = transicionarStatus(promessa, {
      para: "nao_cumprida", em: "2025-06-01", revisor: "Revisora",
      evidencias: [{ descricao: "Documento oficial fictício", tipo: "ato_oficial", data: "2025-05-01", fonte: fonteOficial }],
      contraditorio: contraditorioBuscado,
    });
    expect(antes.ok).toBe(false);

    const semPrazo: Promessa = { ...promessa, prazo: { tipo: "sem_prazo_declarado", descricao: "Sem prazo declarado" } };
    expect(avaliarPrazo(semPrazo, "2030-01-01").alerta).toBe("sem_prazo_com_data");
  });

  it("prazo vencido gera alerta, não muda status sozinho", () => {
    const alerta = avaliarPrazo(promessa, "2026-02-01");
    expect(alerta.alerta).toBe("prazo_vencido_sem_evidencia");
    expect(promessa.status).toBe("registrada");
  });
});

describe("item 9 — município: lacunas e regra do ano", () => {
  it("custo por habitante só com população do mesmo ano", () => {
    const populacao = { 2024: 100000 };
    expect(custoPorHabitanteMunicipio({ valor: 1000000, ano: 2024, populacaoPorAno: populacao })).toEqual({
      status: "ok", ano: 2024, habitantes: 100000, porHabitante: 10,
    });
    const outroAno = custoPorHabitanteMunicipio({ valor: 1000000, ano: 2025, populacaoPorAno: populacao });
    expect(outroAno.status).toBe("sem-populacao-do-periodo");
    expect(custoPorHabitanteMunicipio({ valor: null, ano: 2024, populacaoPorAno: populacao }).status).toBe("sem-valor");
  });

  it("cargo sem fonte vira lacuna, não nome exibido; contrato sem valor não vira zero", () => {
    const payload = montarPayloadMunicipio({
      uf: "SP", municipioNome: "Município Fictício", municipioIbgeId: 3500000,
      prefeito: { nome: "Nome Sem Fonte", cargo: "prefeito", fonte: { ...fonteOficial, url: "" } },
      contratos: [{ id: "c1", orgao: "Órgão fictício", valor: null, anoPublicacao: 2024, fonte: fonteOficial }],
      populacaoPorAno: { 2024: 100000 },
    });
    expect(payload.prefeito).toBeNull();
    expect(payload.lacunas.join(" ")).toMatch(/prefeito/);
    expect(payload.contratos[0].valor).toBeNull();
    expect(payload.contratos[0].custoPorHabitante.status).toBe("sem-valor");
  });
});

describe("item 10 — casas legislativas: inventário honesto e parser SAPL", () => {
  it("só MG (ALMG) e AM (ALEAM/SAPL) constam integrados; resto é lacuna sem URL chutada", () => {
    const casas = inventarioAssembleiasEstaduais();
    expect(casas).toHaveLength(27);
    const integradas = casas.filter((c) => c.cobertura.parlamentares === "integrado").map((c) => c.uf);
    expect(integradas.sort()).toEqual(["AM", "MG"]);
    expect(casas.filter((c) => c.cobertura.parlamentares !== "integrado").every((c) => c.urlDadosAbertos === null)).toBe(true);
    expect(resumoCobertura(casas).aviso).toMatch(/não é cobertura nacional|apenas sobre as casas/i);
  });

  it("parser SAPL normaliza, valida e-mail e rejeita duplicado (fixture fictícia)", () => {
    const registros = [
      { id: 1, nome_parlamentar: "Parlamentar Fictícia", nome_completo: "Nome Completo Fictício", ativo: true, email: "ficticia@example.gov.br" },
      { id: 2, nome_parlamentar: "Outro Fictício", nome_completo: "Outro Completo", ativo: false, email: "invalido" },
    ];
    const parsed = parseParlamentaresSapl(registros, "https://sapl.exemplo.gov.br");
    expect(parsed[0].fonteUrl).toBe("https://sapl.exemplo.gov.br/api/parlamentares/parlamentar/1/");
    expect(parsed[1].email).toBeNull();
    expect(() => parseParlamentaresSapl([registros[0], registros[0]], "https://sapl.exemplo.gov.br")).toThrow(/repetiu/);
    expect(() => parseParlamentaresSapl(registros, "http://sapl.exemplo.gov.br")).toThrow(/HTTPS/);
  });

  it("coleta paginada confere total e falha em snapshot incompleto (fetch fictício)", async () => {
    const pagina = (page: number, results: unknown[], total: number, totalPages: number) =>
      ({ ok: true, json: async () => ({ results, pagination: { total_entries: total, total_pages: totalPages, page } }) }) as Response;
    const registro = { id: 1, nome_parlamentar: "Fictícia", nome_completo: "Fictícia Completa", ativo: true, email: null };
    const completo = (async () => pagina(1, [registro], 1, 1)) as typeof fetch;
    await expect(coletarParlamentaresSapl("https://sapl.exemplo.gov.br", completo)).resolves.toHaveLength(1);
    const incompleto = (async () => pagina(1, [registro], 5, 1)) as typeof fetch;
    await expect(coletarParlamentaresSapl("https://sapl.exemplo.gov.br", incompleto)).rejects.toThrow(/incompleto/);
  });
});

describe("rotas rodada2 sem provider: lacuna explícita, sem dado inventado", () => {
  it("responde inventário, lacunas e validação pura", async () => {
    const app = express();
    app.use(express.json());
    app.use("/api", createRodada2Router());
    const server = app.listen(0);
    try {
      const base = `http://127.0.0.1:${(server.address() as AddressInfo).port}/api`;
      const casas = await (await fetch(`${base}/rodada2/casas-legislativas`)).json();
      expect(casas.resumo.parlamentaresIntegrados).toBe(2);

      const promessas = await (await fetch(`${base}/rodada2/promessas/politico-ficticio`)).json();
      expect(promessas.promessas).toEqual([]);
      expect(promessas.lacuna).toMatch(/Nenhuma promessa/);

      const municipio = await (await fetch(`${base}/rodada2/municipio/SP/3550308`)).json();
      expect(municipio.prefeito).toBeNull();
      expect(municipio.lacunas.length).toBeGreaterThan(0);

      const invalido = await fetch(`${base}/rodada2/municipio/XX/123`);
      expect(invalido.status).toBe(400);
    } finally {
      server.close();
    }
  });
});
