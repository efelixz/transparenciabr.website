// @vitest-environment node
import { expect, it } from "vitest";
import { putObjectArtifact } from "./object-store";

it("rejects traversal, drive paths and Windows separators before accessing files", async () => {
  for (const key of ["../.env", "cases/../../.env", "C:/secrets", "cases\\..\\.env", "/etc/passwd", "cases/./file", ""]) {
    await expect(putObjectArtifact(key, "test")).rejects.toThrow("Chave de artefato inválida");
  }
});
