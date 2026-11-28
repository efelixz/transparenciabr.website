import { expect, it } from "vitest";
import { parseTseMoney, splitTseCsvLine } from "./tseCsv";

it("preserves quoted delimiters and escaped quotes in TSE data", () => {
  expect(splitTseCsvLine('"123";"Casa; imóvel ""A""";"1.234,56"')).toEqual(["123", 'Casa; imóvel "A"', "1.234,56"]);
});
it("parses Brazilian amounts without truncating malformed numbers", () => {
  expect(parseTseMoney("1.234,56")).toBe(1234.56);
  expect(parseTseMoney("100,00")).toBe(100);
  expect(parseTseMoney("100,00 texto")).toBeNaN();
});
