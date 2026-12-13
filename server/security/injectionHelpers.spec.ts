// @vitest-environment node
import { describe, expect, it } from "vitest";
import { escapeLikePattern } from "./sqlLike";
import { escapeSparqlStringLiteral } from "./sparql";

describe("escapeLikePattern", () => {
  it("neutraliza %, _ e a própria barra", () => {
    expect(escapeLikePattern("100%_real\\")).toBe("100\\%\\_real\\\\");
    expect(escapeLikePattern("texto normal")).toBe("texto normal");
  });
});

describe("escapeSparqlStringLiteral", () => {
  it("nome malicioso não fecha o literal nem injeta cláusula", () => {
    const payload = 'x" } UNION { ?s ?p ?o } #';
    const escaped = escapeSparqlStringLiteral(payload);
    expect(escaped).toBe('x\\" } UNION { ?s ?p ?o } #');
    expect(escapeSparqlStringLiteral("a\\b\nc")).toBe("a\\\\b\\nc");
  });
});
