// @vitest-environment node
import { createServer } from "node:http";
import type { AddressInfo } from "node:net";
import express from "express";
import { beforeAll, afterAll, expect, it, vi } from "vitest";
import { getEconomy } from "./economy";
const read = vi.hoisted(() => vi.fn());
const worker = vi.hoisted(() => vi.fn(async () => {}));
vi.mock("../economy/data", () => ({ readEconomySeries: async () => [] }));
vi.mock("../economy/report", () => ({
  readDailyReport: read,
  reportEditions: async () => ["2020-01-01"],
}));
vi.mock("../economy/worker", () => ({ runEconomicWorker: worker }));
let server: ReturnType<typeof createServer>;
let base: string;
beforeAll(async () => {
  const app = express();
  app.get("/api/economia", getEconomy);
  server = app.listen(0, "127.0.0.1");
  await new Promise<void>((resolve) => server.once("listening", resolve));
  base = `http://127.0.0.1:${(server.address() as AddressInfo).port}`;
});
afterAll(async () => {
  server.closeAllConnections();
  await new Promise<void>((resolve) => server.close(() => resolve()));
});
it("keeps the selected daily edition rather than presenting current data as its original inputs", async () => {
  read.mockResolvedValue({
    date: "2020-01-01",
    inputHash: "original-inputs",
    inputs: [],
    proposals: [],
  });
  const response = await fetch(`${base}/api/economia?edition=2020-01-01`);
  const data = await response.json();
  expect(response.status).toBe(200);
  expect(read).toHaveBeenCalledWith("2020-01-01");
  expect(data.report.date).toBe("2020-01-01");
  expect(data.editionDates).toEqual(["2020-01-01"]);
  expect(data.reportInputsChanged).toBe(true);
});
it("rejects impossible, future and repeated date parameters before starting background work", async () => {
  worker.mockClear();
  read.mockClear();
  for (const params of [
    "edition=2026-02-31",
    "edition=2099-01-01",
    "edition=bad",
    "edition=2020-01-01&edition=2020-01-02",
  ])
    expect((await fetch(`${base}/api/economia?${params}`)).status).toBe(400);
  expect(worker).not.toHaveBeenCalled();
  expect(read).not.toHaveBeenCalled();
});
