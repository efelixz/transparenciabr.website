import "dotenv/config";
import { closePgPool } from "./client";
import { closeRedisClient } from "../cache/redis";

process.env.DB_PROVIDER = "postgres";
process.env.ALLOW_SQLITE_FALLBACK = "false";

async function run() {
  try {
    const [{ listPoliticians }, { listCurrentElectedOffices }, { getExploreResults }] =
      await Promise.all([
        import("./politiciansReadAdapter"),
        import("./electedOfficesReadAdapter"),
        import("../routes/explore"),
      ]);

    const politicians = await listPoliticians({ page: 1, pageSize: 12 });
    const offices = await listCurrentElectedOffices();

    // Minimal request/response mocks to validate explore route path with PostgreSQL online.
    const req = {
      query: { q: "lula", page: "1", pageSize: "5" },
    } as any;

    const result: { status?: number; body?: unknown } = {};
    const res = {
      json(payload: unknown) {
        result.body = payload;
        return this;
      },
      status(code: number) {
        result.status = code;
        return this;
      },
      setHeader() {
        return this;
      },
    } as any;

    await getExploreResults(req, res, (() => undefined) as any);

    const ok =
      politicians.items.length > 0 &&
      offices.length > 0 &&
      result.status !== 502 &&
      result.body !== undefined;

    if (!ok) {
      throw new Error(
        `Smoke PostgreSQL falhou: politicians=${politicians.items.length}, offices=${offices.length}, status=${result.status}`,
      );
    }

    console.log(
      JSON.stringify(
        {
          ok: true,
          politicians: politicians.items.length,
          offices: offices.length,
          exploreStatus: result.status ?? 200,
        },
        null,
        2,
      ),
    );
  } catch (error) {
    console.error("[postgres-smoke] erro:", error);
    process.exitCode = 1;
  } finally {
    await Promise.allSettled([closePgPool(), closeRedisClient()]);
  }
}

void run();
