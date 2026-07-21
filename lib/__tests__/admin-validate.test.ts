import { describe, expect, it } from "vitest";
import {
  parsePriceToCents, validateGiftLimits, validateGuestInput, validateImageMeta,
} from "../admin-validate";

describe("validateGuestInput", () => {
  it("aceita nome e telefone válidos", () => {
    expect(validateGuestInput("Ana Silva", "11987654321")).toBeNull();
  });
  it("rejeita nome curto e telefone curto", () => {
    expect(validateGuestInput("A", "11987654321")).toBe("Informe o nome completo.");
    expect(validateGuestInput("Ana Silva", "119876")).toBe("Telefone precisa ter DDD + número (10 ou 11 dígitos).");
    expect(validateGuestInput("Ana", "119876543210000")).toBe("Telefone precisa ter DDD + número (10 ou 11 dígitos).");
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
