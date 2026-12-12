import { afterEach, expect, it, vi } from "vitest";
import { statusLabel, verificarQuery } from "./Verificador";

afterEach(() => vi.unstubAllGlobals());

it("falha de rede nas duas casas é indisponível, nunca 'não encontrado'", async () => {
  vi.stubGlobal("fetch", vi.fn(async () => { throw new Error("rede"); }));
  const result = await verificarQuery("PL 2630/2020");
  expect(result.status).toBe("INDISPONIVEL");
  expect(result.detalhe).toContain("não prova de que a matéria não existe");
});

it("matéria ausente nas duas bases que responderam é não localizada", async () => {
  vi.stubGlobal("fetch", vi.fn(async (url: string) => ({
    ok: true,
    json: async () => (url.includes("camara") ? { dados: [] } : { PesquisaBasicaMateria: { Materias: {} } }),
  })));
  const result = await verificarQuery("PL 9999/2020");
  expect(result.status).toBe("NAO_ENCONTRADO");
});

it("homônimo é parcial e registro localizado não é afirmação confirmada", async () => {
  vi.stubGlobal("fetch", vi.fn(async () => ({
    ok: true,
    json: async () => ({
      items: [
        { nome: "João Silva", cargo: "Vereador", partido: "ABC", estado: "SP", slug: "a" },
        { nome: "João Silva", cargo: "Prefeito", partido: "XYZ", estado: "RJ", slug: "b" },
      ],
    }),
  })));
  const result = await verificarQuery("João Silva");
  expect(result.status).toBe("PARCIAL");
  expect(result.detalhe).toContain("homônimo não é a mesma pessoa");
  expect(statusLabel("CONFIRMADO")).toBe("Registro localizado na fonte");
});

it("afirmação com indicador mostra valor atual sem confirmar a afirmação", async () => {
  vi.stubGlobal("fetch", vi.fn(async () => ({
    ok: true,
    json: async () => [{ label: "IPCA", atual: "4,5%", variacao: null, explicacao: "Índice oficial.", alerta: null, fonte: null }],
  })));
  const result = await verificarQuery("o IPCA zerou esse ano?");
  expect(result.status).toBe("PARCIAL");
  expect(result.alertas?.join(" ")).toContain("não confirma nem refuta");
});
