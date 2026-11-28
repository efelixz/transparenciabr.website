// @vitest-environment node
import { describe, expect, it, vi } from "vitest";
import type { Request, Response } from "express";
import { hashCpf, hashPassword, verifyPassword, requireAdmin, sessionUser, safeSecretEqual } from "./auth";

const query = vi.hoisted(() => vi.fn());
vi.mock("../postgres/client", () => ({ getPgPool: () => ({ query }) }));

describe("password and session security", () => {
  it("salts passwords and rejects incorrect and legacy plaintext passwords", async () => {
    const a = await hashPassword("senha-segura-123");
    const b = await hashPassword("senha-segura-123");
    expect(a).not.toBe(b);
    expect(await verifyPassword("senha-segura-123", a)).toBe(true);
    expect(await verifyPassword("outra-senha-123", a)).toBe(false);
    expect(await verifyPassword("admin123", "admin123")).toBe(false);
    expect(await verifyPassword("senha-segura-123", "scrypt$bad$bad")).toBe(false);
  });
  it("compares administrative secrets without accepting missing or differently sized values", () => {
    expect(safeSecretEqual("segredo", "segredo")).toBe(true);
    expect(safeSecretEqual("segredo", "segredo-diferente")).toBe(false);
    expect(safeSecretEqual(undefined, "segredo")).toBe(false);
    expect(safeSecretEqual(["segredo"], "segredo")).toBe(false);
  });
  it("pseudonymizes CPF and ignores formatting", () => {
    expect(hashCpf("123.456.789-00")).toBe(hashCpf("12345678900"));
    expect(hashCpf("12345678900")).not.toBe("12345678900");
  });
  it("rejects forged mock tokens without querying the database", async () => {
    query.mockClear();
    expect(await sessionUser({ headers: { authorization: "Bearer mock-jwt-token-for-1" } } as Request)).toBeNull();
    expect(query).not.toHaveBeenCalled();
  });
  it("accepts only the signed session cookie format", async () => {
    query.mockResolvedValue({ rows: [{ id: "2", role: "user" }] });
    expect(await sessionUser({ headers: { cookie: `transparencia_session=${"c".repeat(64)}` } } as Request)).toEqual({ id: "2", role: "user" });
    query.mockClear();
    expect(await sessionUser({ headers: { cookie: "transparencia_session=invalid" } } as Request)).toBeNull();
    expect(query).not.toHaveBeenCalled();
  });
  it("denies admin access to anonymous users and regular sessions", async () => {
    const res = { status: vi.fn().mockReturnThis(), json: vi.fn(), setHeader: vi.fn() };
    const next = vi.fn();
    await requireAdmin({ headers: {} } as Request, res as unknown as Response, next);
    expect(res.status).toHaveBeenCalledWith(401);
    query.mockResolvedValue({ rows: [{ id: "1", role: "user" }] });
    expect(await sessionUser({ headers: { authorization: `Bearer ${"a".repeat(64)}` } } as Request)).toEqual({ id: "1", role: "user" });
    await requireAdmin({ headers: { authorization: `Bearer ${"a".repeat(64)}` } } as Request, res as unknown as Response, next);
    expect(res.status).toHaveBeenCalledWith(403);
    expect(next).not.toHaveBeenCalled();
    query.mockResolvedValue({ rows: [] });
    expect(await sessionUser({ headers: { authorization: `Bearer ${"b".repeat(64)}` } } as Request)).toBeNull();
  });
});
