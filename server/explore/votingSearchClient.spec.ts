import { expect, it } from "vitest";
import type { LegislativeMatterListItem } from "@shared/api";
import { votingSearchClient } from "./votingSearchClient";

it("accepts list records without event details without inventing a vote", () => {
  const pending = { id: "pending" } as LegislativeMatterListItem;
  const voted = { id: "voted", resultadoVotacao: "Aprovado" } as LegislativeMatterListItem;
  expect(votingSearchClient.fromMatterItems([pending, voted])).toEqual([voted]);
});
