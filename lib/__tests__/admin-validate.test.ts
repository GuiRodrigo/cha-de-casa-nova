import { describe, expect, it } from "vitest";
import {
  parsePriceToCents, validateGiftLimits, validateGuestName, validateImageMeta,
} from "../admin-validate";
import { parseConvitePayload } from "../admin-validate";

describe("validateGuestName", () => {
  it("aceita nome válido", () => {
    expect(validateGuestName("Ana Silva")).toBeNull();
    expect(validateGuestName("Jô")).toBeNull();
  });
  it("rejeita nome curto", () => {
    expect(validateGuestName("A")).toBe("Informe o nome completo.");
    expect(validateGuestName("  ")).toBe("Informe o nome completo.");
  });
});

describe("validateGiftLimits", () => {
  it("aceita limites >= 1", () => {
    expect(validateGiftLimits(1, 1)).toBeNull();
    expect(validateGiftLimits(10, 3)).toBeNull();
  });
  it("rejeita zero, negativo e não-inteiro", () => {
    expect(validateGiftLimits(0, 1)).toBe("Limites precisam ser números inteiros maiores que zero.");
    expect(validateGiftLimits(3, -1)).toBe("Limites precisam ser números inteiros maiores que zero.");
    expect(validateGiftLimits(2.5, 1)).toBe("Limites precisam ser números inteiros maiores que zero.");
  });
});

describe("parsePriceToCents", () => {
  it("vazio vira null (sem preço)", () => {
    expect(parsePriceToCents("")).toBeNull();
    expect(parsePriceToCents("  ")).toBeNull();
  });
  it("reais inteiros e com centavos", () => {
    expect(parsePriceToCents("250")).toBe(25000);
    expect(parsePriceToCents("99,90")).toBe(9990);
    expect(parsePriceToCents("R$ 1.250,50")).toBe(125050);
  });
  it("inválido", () => {
    expect(parsePriceToCents("abc")).toBe("invalid");
    expect(parsePriceToCents("-10")).toBe("invalid");
  });
});

describe("validateImageMeta", () => {
  it("aceita jpeg/png/webp até 5MB", () => {
    expect(validateImageMeta("image/jpeg", 4 * 1024 * 1024)).toBeNull();
    expect(validateImageMeta("image/png", 1024)).toBeNull();
    expect(validateImageMeta("image/webp", 5 * 1024 * 1024)).toBeNull();
  });
  it("rejeita tipo e tamanho", () => {
    expect(validateImageMeta("image/gif", 1024)).toBe("Use uma imagem JPG, PNG ou WebP.");
    expect(validateImageMeta("application/pdf", 1024)).toBe("Use uma imagem JPG, PNG ou WebP.");
    expect(validateImageMeta("image/jpeg", 5 * 1024 * 1024 + 1)).toBe("A imagem pode ter no máximo 5 MB.");
  });
});

describe("parseConvitePayload", () => {
  const g = (over: Record<string, unknown> = {}) => ({ id: null, name: "Ana Silva", resetAnswer: false, ...over });

  it("payload válido preserva flags", () => {
    const r = parseConvitePayload(JSON.stringify([g(), g({ id: "abc", name: "Bia Reis", resetAnswer: true })]), "[]");
    expect(r).toEqual({
      ok: true,
      guests: [
        { id: null, name: "Ana Silva", resetAnswer: false },
        { id: "abc", name: "Bia Reis", resetAnswer: true },
      ],
      removedIds: [],
    });
  });
  it("JSON malformado e formas erradas falham genérico", () => {
    expect(parseConvitePayload("{", "[]").ok).toBe(false);
    expect(parseConvitePayload("{}", "[]").ok).toBe(false);
    expect(parseConvitePayload("[]", "{").ok).toBe(false);
  });
  it("lista vazia exige um convidado", () => {
    const r = parseConvitePayload("[]", "[]");
    expect(r).toEqual({ ok: false, error: "O convite precisa de pelo menos um convidado." });
  });
  it("convidado inválido no meio rejeita tudo", () => {
    const r = parseConvitePayload(JSON.stringify([g(), g({ name: "X" })]), "[]");
    expect(r.ok).toBe(false);
    if (!r.ok) expect(r.error).toBe("Informe o nome completo.");
  });
  it("removedIds filtra não-strings", () => {
    const r = parseConvitePayload(JSON.stringify([g()]), JSON.stringify(["x", 1, "", "y"]));
    if (r.ok) expect(r.removedIds).toEqual(["x", "y"]);
    expect(r.ok).toBe(true);
  });
});
