import { describe, expect, it } from "vitest";
import type { Promessa } from "../../rodada2/promessas";
import type { ParDiscursoVoto } from "./contratos";
import { ligarDiscursoVoto, ligarPromessas } from "./revisao";
import { montarCardLigado, montarComparadorLigado, montarPerfilLigado } from "./perfil";
import { montarModoEleicao } from "./eleicao";
import { buscarLigado } from "./busca";

// Fixtures sintéticas de ligação (não são dados reais).
const FONTE_OFICIAL = { nome: "Órgão oficial de teste", url: "https://www.camara.leg.br/teste", coletadoEm: "2026-12-12" };
const FONTE_DOC = { nome: "Documento de teste", url: "https://www.gov.br/teste", tipo: "oficial" as const, coletadoEm: "2026-12-12" };
const ID = { politicoId: "p1", slug: "fulana-teste", nome: "Fulana Teste" };

const promessaBase: Promessa = {
  id: "pr1", politicoSlug: "fulana-teste", texto: "Entregar a obra X", tema: "infraestrutura",
  feitaEm: "2025-01-10", fonte: FONTE_DOC,
  prazo: { tipo: "data", dataLimite: "2026-06-30", descricao: "até junho de 2026" },
  status: "registrada", historico: [],
};

describe("lista50/rodada2 · ligação sem loaders = lacuna nomeada por bloco", () => {
  it("perfil agregado: 7 blocos em lacuna, nenhum dado inventado", async () => {
    const perfil = await montarPerfilLigado({ hoje: () => "2026-12-13" }, ID);
    expect(perfil.resumoLigacao).toEqual({ comDado: 0, parcial: 0, lacuna: 7, total: 7 });
    for (const bloco of Object.values(perfil.blocos)) {
      expect(bloco.estado).toBe("lacuna");
      expect(bloco.lacunas.length).toBeGreaterThan(0);
    }
    expect(perfil.blocos.ficha30s.dados?.status).toBe("sem-dado");
    expect(perfil.blocos.quemFinancia.dados?.aviso).toMatch(/não é acusação/);
    expect(perfil.blocos.card.dados?.svgDisponivel).toBe(false);
  });

  it("loader que falha vira lacuna do bloco, sem derrubar o perfil", async () => {
    const perfil = await montarPerfilLigado({
      carregarFicha: () => { throw new Error("base fora"); },
    }, ID);
    expect(perfil.blocos.ficha30s.estado).toBe("lacuna");
    expect(perfil.blocos.ficha30s.lacunas.join(" ")).toMatch(/Loader deste bloco falhou/);
  });
});

describe("15 · promessas: status só público com evidência+revisor+contraditório", () => {
  it("cumprida sem transição registrada sai do público e entra na fila", () => {
    const r = ligarPromessas([{ ...promessaBase, status: "cumprida" }], "2026-12-13");
    expect(r.publicas).toEqual([]);
    expect(r.emRevisao).toBe(1);
    expect(r.fila[0].motivos.join(" ")).toMatch(/sem transição registrada/);
  });

  it("cumprida com entrega oficial + revisor + contraditório é pública", () => {
    const cumprida: Promessa = {
      ...promessaBase, status: "cumprida",
      historico: [{
        de: "em_andamento", para: "cumprida", em: "2026-05-01", revisor: "revisora-teste",
        evidencias: [{ descricao: "Obra entregue", tipo: "entrega_oficial", data: "2026-04-20", fonte: FONTE_DOC }],
        contraditorio: { resultado: "sem_resposta_ate_data", buscadoEm: "2026-04-25" },
      }],
    };
    const r = ligarPromessas([cumprida], "2026-12-13");
    expect(r.publicas).toHaveLength(1);
    expect(r.emRevisao).toBe(0);
    expect(r.fila).toEqual([]);
  });

  it("prazo vencido: pública, status intacto, fila pede evidência (nunca muda sozinho)", () => {
    const r = ligarPromessas([promessaBase], "2026-12-13");
    expect(r.publicas).toHaveLength(1);
    expect(r.publicas[0].promessa.status).toBe("registrada");
    expect(r.publicas[0].alertaPrazo.alerta).toBe("prazo_vencido_sem_evidencia");
    expect(r.fila[0].proximaAcao).toMatch(/NÃO muda sozinho/);
  });
});

describe("16 · discurso×voto: nunca incoerência automática, lado sem fonte redigido", () => {
  const par: ParDiscursoVoto = {
    posicao: {
      id: "pos1", politicoSlug: "fulana-teste", tema: "reforma", texto: "Sou contra.",
      sentido: "contrario", data: "2025-02-01", fonte: FONTE_DOC,
    },
    voto: {
      id: "v1", politicoSlug: "fulana-teste", casa: "Câmara",
      materia: { tipo: "PEC", numero: "1", ano: 2025 }, dataVotacao: "2025-03-01",
      voto: "SIM", votoRotuloBruto: "Sim", fonte: FONTE_DOC,
    },
  };

  it("divergência aparente sem contexto revisado: aguardando, rótulo null", () => {
    const r = ligarDiscursoVoto([par]);
    expect(r.itens[0].avaliacao.estado).toBe("aguardando_contexto");
    expect(r.itens[0].avaliacao.rotuloAutomatico).toBeNull();
    expect(r.itens[0].avaliacao.leitura).toBeNull();
    expect(r.fila).toHaveLength(1);
  });

  it("posição sem fonte válida é redigida do público", () => {
    const semFonte: ParDiscursoVoto = {
      ...par, posicao: { ...par.posicao!, fonte: { nome: "", url: "não-url", tipo: "oficial", coletadoEm: "" } },
    };
    const r = ligarDiscursoVoto([semFonte]);
    expect(r.itens[0].posicao).toBeNull();
    expect(r.itens[0].avaliacao.estado).toBe("sem_dois_lados");
  });
});

describe("12/18 · comparador e card com fonte", () => {
  const politico = (id: number, nome: string) => ({
    id, slug: nome.toLowerCase(), nome, cargo: "Deputada Federal", partido: "XX",
    partidoNome: "Partido X", estado: "SP", regiao: "Sudeste", casa: "Câmara",
    fotoUrl: null, updatedAt: "2026-12-12", statusAtual: "em exercício",
    scoreRisco: 0, nivelRisco: "baixo", ideologiaEstimada: "centro", resumo: "",
  });

  it("campo extra sem fonte oficial vira lacuna; períodos divergentes avisam", () => {
    const r = montarComparadorLigado(
      { politico: politico(1, "A"), camposExtras: [
        { chave: "presenca", rotulo: "Presença", valor: 90, periodo: "2025", fonte: FONTE_OFICIAL },
        { chave: "gasto", rotulo: "Gasto", valor: 1000, periodo: "2025" },
      ]},
      { politico: politico(2, "B"), camposExtras: [
        { chave: "presenca", rotulo: "Presença", valor: 80, periodo: "2024", fonte: FONTE_OFICIAL },
        { chave: "gasto", rotulo: "Gasto", valor: 900, periodo: "2025", fonte: FONTE_OFICIAL },
      ]},
    );
    const presenca = r.camposExtras.find((c) => c.chave === "presenca")!;
    expect(presenca.aviso).toMatch(/Períodos diferentes/);
    const gasto = r.camposExtras.find((c) => c.chave === "gasto")!;
    expect(gasto.valorA).toBeNull();
    expect(gasto.valorB).toBe(900);
    expect(r.lacunas.join(" ")).toMatch(/sem fonte oficial/);
  });

  it("card exige fonte oficial verificável e data real", () => {
    const base = {
      politicianName: "Fulana Teste", matterLabel: "PL 1/2025", vote: "Sim",
      voteDate: "2025-03-01", sourceName: "Câmara dos Deputados",
    };
    expect(montarCardLigado(null).disponivel).toBe(false);
    expect(montarCardLigado({ ...base }).disponivel).toBe(false); // sem sourceUrl
    expect(montarCardLigado({ ...base, voteDate: "2025-02-30", sourceUrl: FONTE_OFICIAL.url }).disponivel).toBe(false);
    const ok = montarCardLigado({ ...base, sourceUrl: FONTE_OFICIAL.url });
    expect(ok.disponivel).toBe(true);
    if (ok.disponivel) {
      expect(ok.svg).toContain("Fonte: Câmara dos Deputados");
      expect(ok.svg).toContain(FONTE_OFICIAL.url);
    }
  });
});

describe("19/20 · busca honesta e modo eleição com calendário TSE", () => {
  it("fora de escopo: lacuna + perguntas suportadas, sem inventar resposta", async () => {
    const r = await buscarLigado({}, "Qual é o sentido da vida?");
    expect(r.ok).toBe(true);
    if (r.ok) {
      expect(r.resposta.status).toBe("lacuna");
      expect(r.resposta.dados.perguntasSuportadas.length).toBeGreaterThan(0);
      expect(r.resposta.dados.resultado).toBeNull();
    }
    expect((await buscarLigado({}, "  ")).ok).toBe(false);
  });

  it("modo eleição sem loaders: calendário oficial de pé, candidaturas em lacuna", async () => {
    const r = await montarModoEleicao({ hoje: () => "2026-12-13" }, { uf: "SP" });
    expect(r.eleicao.dados.fase).toBe("pos_eleicao");
    expect(r.eleicao.dados.calendario.length).toBeGreaterThan(0);
    expect(r.calendario.passados.length).toBeGreaterThan(0);
    expect(r.calendario.passados[0].fonte.url).toContain("tse.jus.br");
    expect(r.lacunas.join(" ")).toMatch(/Loader de candidaturas TSE não ligado|Nenhuma candidatura/);
    expect(r.orientacaoLocalVotacao.lacuna).toMatch(/Não exibimos o local de votação/);
  });

  it("evento sem fonte .jus.br é descartado e contado como lacuna", async () => {
    const r = await montarModoEleicao({
      hoje: () => "2026-09-01",
      carregarEventosEleitorais: () => [{
        id: "x", titulo: "Prazo inventado", tipo: "prazo", data: "2026-09-10",
        descricao: "sem fonte oficial", documentosNecessarios: [], uf: "SP",
        fonte: { nome: "Blog", url: "https://exemplo.com/prazo", tipo: "noticia", coletadoEm: "2026-09-01" },
      }],
    }, { uf: "SP" });
    expect(r.lacunas.join(" ")).toMatch(/descartado\(s\) por não ter fonte oficial/);
    expect(JSON.stringify(r.calendario)).not.toContain("Prazo inventado");
  });
});
