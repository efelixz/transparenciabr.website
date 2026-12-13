import { describe, expect, it } from "vitest";
import { CURATED_SCANDAL_DOSSIERS } from "../data/curatedScandalDossiers";
import { seedCuratedDossiers } from "./monitoramentoCli";

describe("seed de dossiês documentados", () => {
  it("é idempotente e não promove nada sem gate editorial", async () => {
    const inserted = new Map<string, any>();
    const pool = {
      query: async (_sql: string, params?: unknown[]) => {
        const [slug, itemId, payload] = params as [string, string, string];
        const key = `${slug}|curated_dossier|${itemId}`;
        if (inserted.has(key)) return { rows: [] }; // ON CONFLICT DO NOTHING
        inserted.set(key, JSON.parse(payload));
        return { rows: [{ id: inserted.size }] };
      },
    };

    const first = await seedCuratedDossiers(pool);
    expect(first.inseridos).toBe(CURATED_SCANDAL_DOSSIERS.length);
    expect(first.jaExistiam).toBe(0);

    const second = await seedCuratedDossiers(pool);
    expect(second.inseridos).toBe(0);
    expect(second.jaExistiam).toBe(CURATED_SCANDAL_DOSSIERS.length);

    for (const dossier of CURATED_SCANDAL_DOSSIERS) {
      const payload = inserted.get(`${dossier.id}|curated_dossier|${dossier.id}`);
      // Seed preserva o estado editorial original: nada é promovido.
      expect(payload.publicavelComoDossie).toBe(false);
      expect(payload.reviewStatus).toBe(dossier.reviewStatus);
      expect(payload.reviewStatus).not.toBe("aprovado");
    }
  });
});
