import { beforeEach, expect, it, vi } from "vitest";
import axios from "axios";
import { regionSearchClient } from "./regionSearchClient";
vi.mock("axios", () => ({ default: { get: vi.fn() } }));
vi.mock("../legislative/cache", () => ({ getCached: () => null, setCached: vi.fn() }));
beforeEach(() => vi.clearAllMocks());
it("opens the initial state view without downloading every municipality", async () => {
  vi.mocked(axios.get).mockResolvedValue({ data: [{ id: 35, nome: "São Paulo", sigla: "SP" }] });
  const response = await regionSearchClient.search("");
  expect(response.items[0].nome).toBe("São Paulo");
  expect(axios.get).toHaveBeenCalledTimes(1);
  expect(axios.get).toHaveBeenCalledWith(expect.stringContaining("/estados"), expect.anything());
});
