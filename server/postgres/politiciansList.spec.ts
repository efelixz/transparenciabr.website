// @vitest-environment node
import { expect, it, vi } from "vitest";
const query = vi.hoisted(() => vi.fn());
vi.mock("./client", () => ({ getPgPool: () => ({ query }) }));
vi.mock("../cache/redis", () => ({ getCacheNamespaceVersion: async () => "test", getJsonCache: async () => null, setJsonCache: async () => {} }));
import { listPoliticians } from "./politiciansReadAdapter";
it("uses a direct offset for deep pages and sorts the entire source dataset", async () => {
  query.mockImplementation(async (sql: string) => sql.includes("COUNT(*)") ? { rows: [{ total: "71753" }] } : { rows: [] });
  const result = await listPoliticians({ page: 5000, pageSize: 12, sort: "office", activeOnly: true });
  expect(query).toHaveBeenCalledTimes(2);
  const [sql, params] = query.mock.calls[1];
  expect(sql).toContain("ORDER BY office_title");
  expect(sql).toContain("EXISTS (SELECT 1 FROM elected_offices_current");
  expect(params).toEqual([12, 59988]);
  expect(result.meta.page).toBe(5000);
});
