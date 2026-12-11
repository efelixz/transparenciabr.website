import { describe, expect, it } from "vitest";
import { isValidE164, isValidEmail, maskEmail, maskPhone, sendDossierEmail, sendDossierWhatsapp } from "./channels";

describe("dispatch configuration gate", () => {
  it("does not send email without SMTP configuration", async () => {
    const result = await sendDossierEmail({ to: "a@b.co", subject: "s", text: "t", pdf: Buffer.from("x"), filename: "f.pdf" }, {});
    expect(result.status).toBe("nao_configurado");
  });

  it("does not call the WhatsApp API without credentials", async () => {
    const original = globalThis.fetch;
    let called = false;
    globalThis.fetch = (async () => { called = true; return new Response("{}"); }) as typeof fetch;
    try {
      const result = await sendDossierWhatsapp({ to: "+5511999998888", caption: "c", pdf: Buffer.from("x"), filename: "f.pdf" }, {});
      expect(result.status).toBe("nao_configurado");
      expect(called).toBe(false);
    } finally {
      globalThis.fetch = original;
    }
  });
});

describe("recipient handling", () => {
  it("masks recipients so logs and responses do not keep them in full", () => {
    expect(maskEmail("maria@exemplo.org")).toBe("m***@exemplo.org");
    expect(maskPhone("+5511999998888")).toBe("+55 ** *****-88");
  });

  it("validates email and E.164 phone formats", () => {
    expect(isValidEmail("a@b.co")).toBe(true);
    expect(isValidEmail("nao-e-email")).toBe(false);
    expect(isValidE164("+5511999998888")).toBe(true);
    expect(isValidE164("11999998888")).toBe(false);
  });
});
