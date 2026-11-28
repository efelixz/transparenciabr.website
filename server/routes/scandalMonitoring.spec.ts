import { describe, expect, it } from "vitest";
import { extractEntities, extractOfficialLinks } from "./scandalMonitoring";

describe("monitoramento jornalístico", () => {
  it("extrai entidades institucionais sem transformar menção em acusação", () => {
    const entities = extractEntities("PF e CVM acompanham o Banco Master; um senador pediu esclarecimentos.");
    expect(entities.map((item) => item.name)).toEqual(expect.arrayContaining(["PF", "CVM", "Banco Master", "senador"]));
  });

  it("aceita apenas links de fontes oficiais conhecidas", () => {
    const links = extractOfficialLinks("https://www.gov.br/cvm/noticia https://example.com/noticia https://www.mpf.mp.br/arquivo");
    expect(links).toEqual(["https://www.gov.br/cvm/noticia", "https://www.mpf.mp.br/arquivo"]);
  });
});
