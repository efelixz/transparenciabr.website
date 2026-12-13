// @vitest-environment node
import { describe, expect, it } from "vitest";
import { imageBytesMatchContentType } from "./remoteImage";

describe("foto remota: magic bytes conferem com o tipo declarado", () => {
  it("aceita raster de verdade", () => {
    expect(imageBytesMatchContentType(Buffer.from([0xff,0xd8,0xff,0xe0,0,0,0,0,0,0,0,0]), "image/jpeg")).toBe(true);
    expect(imageBytesMatchContentType(Buffer.from([0x89,0x50,0x4e,0x47,0x0d,0x0a,0x1a,0x0a,0,0,0,0]), "image/png")).toBe(true);
    expect(imageBytesMatchContentType(Buffer.from("GIF89a......"), "image/gif")).toBe(true);
    expect(imageBytesMatchContentType(Buffer.from("RIFF....WEBP"), "image/webp")).toBe(true);
  });
  it("recusa HTML/SVG disfarçado de imagem", () => {
    expect(imageBytesMatchContentType(Buffer.from("<html><script>alert(1)</script>"), "image/png")).toBe(false);
    expect(imageBytesMatchContentType(Buffer.from("<svg onload=alert(1)>........"), "image/jpeg")).toBe(false);
    expect(imageBytesMatchContentType(Buffer.from("curto"), "image/png")).toBe(false);
  });
});
