// @vitest-environment node
import { describe, expect, it, vi } from "vitest";
import {
  initialRoleForEmail,
  isAdminEmail,
  parseAdminEmails,
  promoteIfAdminEmail,
} from "./adminBootstrap";

describe("ADMIN_EMAILS (bootstrap de admin)", () => {
  it("normaliza lista: espaços, caixa alta e vazios", () => {
    expect([...parseAdminEmails(" Dono@Exemplo.org , outro@exemplo.org,, ")]).toEqual([
      "dono@exemplo.org",
      "outro@exemplo.org",
    ]);
    expect(isAdminEmail(" DONO@exemplo.org ", "dono@exemplo.org")).toBe(true);
  });

  it("e-mail exato da lista vira admin; fora da lista, não", () => {
    expect(initialRoleForEmail("dono@exemplo.org", "dono@exemplo.org")).toBe("admin");
    expect(initialRoleForEmail("dono@exemplo.org.evil.com", "dono@exemplo.org")).toBe("user");
    expect(initialRoleForEmail("outro@exemplo.org", "dono@exemplo.org")).toBe("user");
  });

  it("sem variável ou lista vazia, ninguém vira admin", () => {
    expect(initialRoleForEmail("dono@exemplo.org", undefined)).toBe("user");
    expect(initialRoleForEmail("dono@exemplo.org", "")).toBe("user");
    expect(initialRoleForEmail("dono@exemplo.org", " , ,")).toBe("user");
  });

  it("promove no login só quem está na lista; já admin não escreve", async () => {
    const query = vi.fn(async () => ({ rows: [{ id: 7 }] }));
    const db = { query };
    await expect(
      promoteIfAdminEmail(db, { id: 7, email: "dono@exemplo.org", role: "user" }, "dono@exemplo.org"),
    ).resolves.toBe(true);
    expect(query).toHaveBeenCalledTimes(1);

    query.mockClear();
    await expect(
      promoteIfAdminEmail(db, { id: 8, email: "outro@exemplo.org", role: "user" }, "dono@exemplo.org"),
    ).resolves.toBe(false);
    await expect(
      promoteIfAdminEmail(db, { id: 7, email: "dono@exemplo.org", role: "admin" }, ""),
    ).resolves.toBe(true); // remoção da lista não rebaixa
    expect(query).not.toHaveBeenCalled();
  });
});
