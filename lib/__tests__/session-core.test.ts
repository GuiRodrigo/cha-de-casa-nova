import { describe, expect, it } from "vitest";
import { signSession, verifySession } from "../session-core";

const SECRET = "test-secret";
const NOW = 1_700_000_000_000;

describe("session token", () => {
  it("assina e verifica", () => {
    const t = signSession("guest-123", NOW + 1000, SECRET);
    expect(verifySession(t, NOW, SECRET)).toBe("guest-123");
  });
  it("rejeita token expirado", () => {
    const t = signSession("guest-123", NOW - 1, SECRET);
    expect(verifySession(t, NOW, SECRET)).toBeNull();
  });
  it("rejeita assinatura adulterada", () => {
    const t = signSession("guest-123", NOW + 1000, SECRET);
    expect(verifySession(t.slice(0, -2) + "xx", NOW, SECRET)).toBeNull();
    expect(verifySession(t.replace("guest-123", "guest-666"), NOW, SECRET)).toBeNull();
  });
  it("rejeita segredo errado e lixo", () => {
    const t = signSession("guest-123", NOW + 1000, SECRET);
    expect(verifySession(t, NOW, "outro")).toBeNull();
    expect(verifySession("abc", NOW, SECRET)).toBeNull();
    expect(verifySession("", NOW, SECRET)).toBeNull();
  });
});
