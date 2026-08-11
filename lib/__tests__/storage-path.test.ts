import { describe, expect, it } from "vitest";
import { BUCKET_URL_MARKER, storagePathFromUrl } from "../storage-path";

const base = `https://abc.supabase.co${BUCKET_URL_MARKER}`;

describe("storagePathFromUrl", () => {
  it("extrai o caminho de uma URL do nosso bucket", () => {
    expect(storagePathFromUrl(`${base}uploads/abc-123.webp`)).toBe("uploads/abc-123.webp");
  });

  it("decodifica caracteres escapados", () => {
    expect(storagePathFromUrl(`${base}uploads/foto%20nova.png`)).toBe("uploads/foto nova.png");
  });

  it("ignora URL de outro domínio", () => {
    expect(storagePathFromUrl("https://exemplo.com/foto.jpg")).toBeNull();
  });

  it("ignora URL do bucket sem caminho", () => {
    expect(storagePathFromUrl(base)).toBeNull();
  });
});
