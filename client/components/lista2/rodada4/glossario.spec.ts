import { describe, expect, it } from "vitest";
import { buscarTermo, GLOSSARIO, ligarTermos } from "./glossario";
import { progressoTrilha, TRILHA_PRIMEIRO_VOTO } from "./jovemCidadao";
import { decidirRegistroPwa } from "./registrarPwa";

describe("glossário sem juridiquês (item 17)", () => {
  it("cobre os termos pedidos, curtos e sem número/fato específico inventado", () => {
    for (const nome of ["PEC", "emenda parlamentar", "contingenciamento", "precatório", "CPGF"]) {
      expect(buscarTermo(nome), nome).toBeDefined();
    }
    expect(GLOSSARIO.length).toBeGreaterThanOrEqual(20);
    for (const termo of GLOSSARIO) {
      expect(termo.definicao.length).toBeGreaterThan(30);
      expect(termo.definicao.length).toBeLessThan(400);
    }
  });

  it("liga termos preservando o texto original exatamente", () => {
    const texto = "A PEC muda a Constituição; o contingenciamento segurou parte do gasto.";
    const segmentos = ligarTermos(texto);
    expect(segmentos.map((s) => s.texto).join("")).toBe(texto);
    const termos = segmentos.filter((s) => s.tipo === "termo").map((s) => (s.tipo === "termo" ? s.termo.termo : ""));
    expect(termos).toEqual(["PEC", "contingenciamento"]);
  });

  it("forma mais longa vence e alias é reconhecido", () => {
    const segmentos = ligarTermos("A emenda constitucional foi promulgada e o cartão corporativo, publicado.");
    const termos = segmentos.filter((s) => s.tipo === "termo").map((s) => (s.tipo === "termo" ? s.termo.termo : ""));
    expect(termos).toEqual(["emenda constitucional", "CPGF"]);
  });

  it("não marca dentro de outra palavra nem repete o mesmo termo por padrão", () => {
    const segmentos = ligarTermos("O veto chegou; vetores não contam. Outro veto depois.");
    const marcados = segmentos.filter((s) => s.tipo === "termo");
    expect(marcados).toHaveLength(1);
    expect(marcados[0].texto).toBe("veto");
    const todas = ligarTermos("veto e veto", { todas: true }).filter((s) => s.tipo === "termo");
    expect(todas).toHaveLength(2);
  });

  it("texto sem termo volta como um segmento só; vazio volta vazio", () => {
    expect(ligarTermos("nada aqui")).toEqual([{ tipo: "texto", texto: "nada aqui" }]);
    expect(ligarTermos("")).toEqual([]);
  });
});

describe("jovem cidadão (item 18)", () => {
  it("trilha reutiliza rotas existentes e não afirma data/prazo de eleição", () => {
    const rotas = TRILHA_PRIMEIRO_VOTO.flatMap((p) => (p.rota ? [p.rota.caminho] : []));
    for (const rota of rotas) {
      expect(["/politicos", "/votacoes", "/verificador", "/radar-regional", "/contratos", "/economia"]).toContain(rota);
    }
    const textoTodo = TRILHA_PRIMEIRO_VOTO.map((p) => `${p.texto} ${p.aviso ?? ""}`).join(" ");
    expect(textoTodo).not.toMatch(/\b\d{2}\/\d{2}\/\d{4}\b/);
    expect(textoTodo).toMatch(/TSE/);
  });

  it("progresso conta só passos válidos da trilha", () => {
    expect(progressoTrilha(new Set())).toMatchObject({ concluidos: 0, percentual: 0, completa: false });
    const todos = new Set(TRILHA_PRIMEIRO_VOTO.map((p) => p.id));
    expect(progressoTrilha(todos)).toMatchObject({ percentual: 100, completa: true });
    expect(progressoTrilha(new Set(["passo-inventado"])).concluidos).toBe(0);
  });
});

describe("registro do PWA no cliente (item 19)", () => {
  it("só HTTPS ou localhost, com suporte", () => {
    expect(decidirRegistroPwa({ protocolo: "https:", hostname: "transparenciabr.website", temServiceWorker: true }).registrar).toBe(true);
    expect(decidirRegistroPwa({ protocolo: "http:", hostname: "transparenciabr.website", temServiceWorker: true }).registrar).toBe(false);
    expect(decidirRegistroPwa({ protocolo: "https:", hostname: "transparenciabr.website", temServiceWorker: false }).registrar).toBe(false);
  });
});
