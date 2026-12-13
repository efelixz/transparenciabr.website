// @vitest-environment node
import { describe, expect, it } from "vitest";
import { isPrivateOrReservedIp, isSafeRemoteImageUrl, sanitizeRasterImageContentType } from "./remoteImage";
import { safeErrorMessage } from "./errors";
import { resolvePgConnectionConfig } from "../postgres/client";
import { resolveRedisClientOptions } from "../cache/redis";
import { isAllowedPoliticianColumn } from "../dossier/dossier-field-resolver";

describe("Heroku and security hardening", () => {
  it("blocks private, loopback, metadata IPs and unsafe URL schemes", () => {
    expect(isPrivateOrReservedIp("127.0.0.1")).toBe(true);
    expect(isPrivateOrReservedIp("169.254.169.254")).toBe(true);
    expect(isPrivateOrReservedIp("10.0.0.5")).toBe(true);
    expect(isPrivateOrReservedIp("172.16.0.1")).toBe(true);
    expect(isPrivateOrReservedIp("192.168.1.10")).toBe(true);
    expect(isPrivateOrReservedIp("::1")).toBe(true);
    expect(isPrivateOrReservedIp("::ffff:127.0.0.1")).toBe(true);
    expect(isPrivateOrReservedIp("8.8.8.8")).toBe(false);

    expect(isSafeRemoteImageUrl("http://169.254.169.254/latest/meta-data/")).toBe(false);
    expect(isSafeRemoteImageUrl("http://localhost:5432/")).toBe(false);
    expect(isSafeRemoteImageUrl("file:///etc/passwd")).toBe(false);
    expect(isSafeRemoteImageUrl("https://user:pass@example.com/photo.jpg")).toBe(false);
    expect(isSafeRemoteImageUrl("https://www.camara.leg.br/internet/deputado/bandep/12345.jpg")).toBe(true);
  });

  it("allows only safe raster image MIME types and rejects SVG/HTML", () => {
    expect(sanitizeRasterImageContentType("image/jpeg; charset=binary")).toBe("image/jpeg");
    expect(sanitizeRasterImageContentType("image/jpg")).toBe("image/jpeg");
    expect(sanitizeRasterImageContentType("image/png")).toBe("image/png");
    expect(sanitizeRasterImageContentType("image/webp")).toBe("image/webp");
    expect(sanitizeRasterImageContentType("image/svg+xml")).toBeNull();
    expect(sanitizeRasterImageContentType("text/html; charset=utf-8")).toBeNull();
    expect(sanitizeRasterImageContentType(undefined)).toBeNull();
  });

  it("resolves Postgres SSL for managed cloud vs internal Docker/Coolify networks", () => {
    const cloudProd = resolvePgConnectionConfig({
      NODE_ENV: "production",
      DATABASE_URL: "postgres://user:pass@ec2-host.compute-1.amazonaws.com:5432/dbname",
    });
    expect(cloudProd.connectionString).toContain("ec2-host.compute-1.amazonaws.com");
    // Seguro por padrão: certificado verificado sem precisar de flag.
    expect(cloudProd.ssl).toEqual({ rejectUnauthorized: true });
    expect(cloudProd.max).toBe(10);

    const coolifyInternal = resolvePgConnectionConfig({
      NODE_ENV: "production",
      DATABASE_URL: "postgresql://transbrasil:secret@postgres:5432/transbrasil",
    });
    expect(coolifyInternal.ssl).toBe(false);

    const explicitSslMode = resolvePgConnectionConfig({
      NODE_ENV: "production",
      DATABASE_URL: "postgresql://transbrasil:secret@db.interno:5432/transbrasil?sslmode=require",
    });
    expect(explicitSslMode.ssl).toEqual({ rejectUnauthorized: true });

    // Opt-out explícito continua possível (certificado autoassinado).
    const selfSigned = resolvePgConnectionConfig({
      NODE_ENV: "production",
      DATABASE_URL: "postgresql://transbrasil:secret@ec2-host.compute-1.amazonaws.com:5432/transbrasil",
      POSTGRES_SSL_REJECT_UNAUTHORIZED: "false",
    });
    expect(selfSigned.ssl).toEqual({ rejectUnauthorized: false });

    const strictSsl = resolvePgConnectionConfig({
      NODE_ENV: "production",
      DATABASE_URL: "postgres://user:pass@ec2-host.compute-1.amazonaws.com:5432/db",
      POSTGRES_SSL_REJECT_UNAUTHORIZED: "true",
    });
    expect(strictSsl.ssl).toEqual({ rejectUnauthorized: true });

    const localDev = resolvePgConnectionConfig({
      NODE_ENV: "development",
      POSTGRES_URL: "postgresql://transbrasil:secret@127.0.0.1:5432/transbrasil",
    });
    expect(localDev.ssl).toBe(false);

    // Sem URL: campos discretos, senha nunca interpolada em connection
    // string (caractere especial na senha nao quebra nem muda o host).
    const discrete = resolvePgConnectionConfig({
      NODE_ENV: "production",
      POSTGRES_HOST: "postgres",
      POSTGRES_USER: "transbrasil",
      POSTGRES_PASSWORD: "s3nha@com:caracteres/especiais",
      POSTGRES_DB: "transbrasil",
      POSTGRES_SSL: "false",
    });
    expect(discrete.connectionString).toBeUndefined();
    expect(discrete.host).toBe("postgres");
    expect(discrete.password).toBe("s3nha@com:caracteres/especiais");
    expect(discrete.ssl).toBe(false);
  });

  it("resolves Heroku REDIS_TLS_URL with TLS socket options", () => {
    const tlsOptions = resolveRedisClientOptions({
      REDIS_TLS_URL: "rediss://:pass@ec2-redis.compute-1.amazonaws.com:12345",
      REDIS_URL: "redis://:pass@ec2-redis.compute-1.amazonaws.com:12344",
    });
    expect(tlsOptions).toEqual({
      url: "rediss://:pass@ec2-redis.compute-1.amazonaws.com:12345",
      password: "pass",
      socket: { tls: true, rejectUnauthorized: true, connectTimeout: 5000 },
    });

    const plainOptions = resolveRedisClientOptions({
      REDIS_URL: "redis://127.0.0.1:6379",
    });
    expect(plainOptions).toEqual({ url: "redis://127.0.0.1:6379", socket: { connectTimeout: 5000 } });
  });

  it("hides internal error messages in production", () => {
    const prev = process.env.NODE_ENV;
    try {
      process.env.NODE_ENV = "production";
      expect(safeErrorMessage(new Error("password authentication failed for user"), "Erro interno.")).toBe("Erro interno.");
      process.env.NODE_ENV = "development";
      expect(safeErrorMessage(new Error("detalhe local"), "Erro interno.")).toBe("detalhe local");
    } finally {
      process.env.NODE_ENV = prev;
    }
  });

  it("validates politician SQL column allowlist", () => {
    expect(isAllowedPoliticianColumn("email")).toBe(true);
    expect(isAllowedPoliticianColumn("id_camara")).toBe(true);
    expect(isAllowedPoliticianColumn("email; DROP TABLE politicians--")).toBe(false);
    expect(isAllowedPoliticianColumn("password_hash")).toBe(false);
  });

  it("exposes GET /api/auth/me returning 401 when unauthenticated", async () => {
    const express = (await import("express")).default;
    const { authRoutes } = await import("../routes/auth");
    const app = express();
    app.use("/api/auth", authRoutes);
    const server = await new Promise<import("node:http").Server>((resolve) => {
      const s = app.listen(0, "127.0.0.1", () => resolve(s));
    });
    try {
      const address = server.address();
      if (!address || typeof address === "string") throw new Error("unexpected address");
      const res = await fetch(`http://127.0.0.1:${address.port}/api/auth/me`);
      expect(res.status).toBe(401);
      expect(res.headers.get("cache-control")).toBe("no-store");
    } finally {
      await new Promise<void>((resolve) => server.close(() => resolve()));
    }
  });

  it("rejects non-HTTP(S) links and invalid IDs in scandal review route", async () => {
    const { updateScandalReview } = await import("../routes/scandalReview");
    const makeRes = () => {
      const res: any = { statusCode: 200, body: null };
      res.status = (code: number) => { res.statusCode = code; return res; };
      res.json = (payload: any) => { res.body = payload; return res; };
      return res;
    };

    const resJs = makeRes();
    await updateScandalReview(
      { params: { id: "1" }, body: { status: "approved", investigationLinks: ["javascript:alert(1)"] } } as any,
      resJs,
      () => {},
    );
    expect(resJs.statusCode).toBe(400);

    const resBadId = makeRes();
    await updateScandalReview(
      { params: { id: "not-a-number" }, body: { status: "approved" } } as any,
      resBadId,
      () => {},
    );
    expect(resBadId.statusCode).toBe(400);
  });

  it("enforces validation and authentication on password reset, profile, settings, AI moderation, and backfill", async () => {
    const express = (await import("express")).default;
    const { authRoutes } = await import("../routes/auth");
    const { patchAiSummaryModeration } = await import("../routes/infra");
    const { createServer } = await import("../index");

    const app = express();
    app.use(express.json());
    app.use("/api/auth", authRoutes);
    const server = await new Promise<import("node:http").Server>((resolve) => {
      const s = app.listen(0, "127.0.0.1", () => resolve(s));
    });
    const prevSmtpHost = process.env.SMTP_HOST;
    const prevSmtpFrom = process.env.SMTP_FROM;
    delete process.env.SMTP_HOST;
    delete process.env.SMTP_FROM;
    try {
      const address = server.address();
      if (!address || typeof address === "string") throw new Error("unexpected address");
      const base = `http://127.0.0.1:${address.port}`;

      const forgotNoSmtp = await fetch(`${base}/api/auth/forgot-password`, {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ email: "teste@exemplo.org" }),
      });
      expect(forgotNoSmtp.status).toBe(503);

      const resetBadToken = await fetch(`${base}/api/auth/reset-password`, {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ token: "curto", newPassword: "senha-muito-forte-123" }),
      });
      expect(resetBadToken.status).toBe(400);

      const profileAnon = await fetch(`${base}/api/auth/profile`, {
        method: "PATCH",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ full_name: "Nome Teste" }),
      });
      expect(profileAnon.status).toBe(401);

      const settingsAnon = await fetch(`${base}/api/auth/settings`);
      expect(settingsAnon.status).toBe(401);
    } finally {
      if (prevSmtpHost !== undefined) process.env.SMTP_HOST = prevSmtpHost;
      if (prevSmtpFrom !== undefined) process.env.SMTP_FROM = prevSmtpFrom;
      server.closeAllConnections?.();
      await new Promise<void>((resolve) => server.close(() => resolve()));
    }

    // AI moderation validation
    const makeRes = () => {
      const res: any = { statusCode: 200, body: null };
      res.status = (code: number) => { res.statusCode = code; return res; };
      res.json = (payload: any) => { res.body = payload; return res; };
      return res;
    };
    const badSlugRes = makeRes();
    await patchAiSummaryModeration({ params: { slug: "bad slug!" }, body: { status: "approved" } } as any, badSlugRes, () => {});
    expect(badSlugRes.statusCode).toBe(400);

    const badStatusRes = makeRes();
    await patchAiSummaryModeration({ params: { slug: "deputado-teste" }, body: { status: "invalid" } } as any, badStatusRes, () => {});
    expect(badStatusRes.statusCode).toBe(400);

    // /api/backfill/* mounted and protected by requireAdmin in createServer()
    const fullApp = createServer();
    const fullServer = await new Promise<import("node:http").Server>((resolve) => {
      const s = fullApp.listen(0, "127.0.0.1", () => resolve(s));
    });
    try {
      const addr = fullServer.address();
      if (!addr || typeof addr === "string") throw new Error("unexpected address");
      const bfRes = await fetch(`http://127.0.0.1:${addr.port}/api/backfill/status`);
      expect(bfRes.status).toBe(401);
      const aiRes = await fetch(`http://127.0.0.1:${addr.port}/api/infra/ai/summaries`);
      expect(aiRes.status).toBe(401);
    } finally {
      fullServer.closeAllConnections?.();
      await new Promise<void>((resolve) => fullServer.close(() => resolve()));
    }
  }, 20_000);

  it("resolves auto-sync schedule defaults to 09:00 and 20:00 America/Sao_Paulo with invalid cron fallback", async () => {
    const { resolveAutoSyncConfig, DEFAULT_AUTO_SYNC_CRON, DEFAULT_AUTO_SYNC_TIMEZONE } = await import("../postgres/autoSync");

    const defaults = resolveAutoSyncConfig({});
    expect(defaults).toEqual({
      enabled: true,
      bootstrapOnEmpty: true,
      cronExpression: "0 9,20 * * *",
      timezone: "America/Sao_Paulo",
      votesLimit: 50,
    });
    expect(defaults.cronExpression).toBe(DEFAULT_AUTO_SYNC_CRON);
    expect(defaults.timezone).toBe(DEFAULT_AUTO_SYNC_TIMEZONE);

    const invalidCron = resolveAutoSyncConfig({
      AUTO_SYNC_CRON: "not-a-valid-cron",
      AUTO_SYNC_ENABLED: "false",
      AUTO_SYNC_BOOTSTRAP_ON_EMPTY: "false",
      AUTO_SYNC_VOTES_LIMIT: "120",
    });
    expect(invalidCron.cronExpression).toBe("0 9,20 * * *");
    expect(invalidCron.enabled).toBe(false);
    expect(invalidCron.bootstrapOnEmpty).toBe(false);
    expect(invalidCron.votesLimit).toBe(120);
  });
});
