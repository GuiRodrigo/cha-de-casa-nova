import { describe, expect, it } from "vitest";
import {
  formatDateUpper, formatDayMonth, formatFullDate, formatPhoneMask,
  formatPrice, formatTime, normalizeName, normalizePhone,
} from "../format";

describe("normalizePhone", () => {
  it("mantém só dígitos", () => {
    expect(normalizePhone("(11) 98765-4321")).toBe("11987654321");
    expect(normalizePhone("+55 11 98765 4321")).toBe("5511987654321");
    expect(normalizePhone("")).toBe("");
  });
});

describe("normalizeName", () => {
  it("trim, minúsculas, sem acentos, espaços colapsados", () => {
    expect(normalizeName("  João  Câmara ")).toBe("joao camara");
    expect(normalizeName("ANA")).toBe("ana");
  });
});

describe("formatPhoneMask", () => {
  it("aplica máscara progressiva", () => {
    expect(formatPhoneMask("11")).toBe("11");
    expect(formatPhoneMask("119876")).toBe("(11) 9876");
    expect(formatPhoneMask("11987654321")).toBe("(11) 98765-4321");
    expect(formatPhoneMask("1187654321")).toBe("(11) 8765-4321");
    expect(formatPhoneMask("119876543219999")).toBe("(11) 98765-4321");
  });
});

describe("datas", () => {
  it("formata por extenso em pt-BR", () => {
    expect(formatFullDate("2026-09-17")).toBe("Quinta-feira, 17 de setembro");
    expect(formatDayMonth("2026-09-10")).toBe("10 de setembro");
    expect(formatDateUpper("2026-09-17")).toBe("17 DE SETEMBRO");
  });
});

describe("formatTime", () => {
  it("formata hora curta", () => {
    expect(formatTime("15:00:00")).toBe("15h");
    expect(formatTime("15:30:00")).toBe("15h30");
    expect(formatTime("09:00:00")).toBe("9h");
  });
});

describe("formatPrice", () => {
  it("reais sem centavos quando inteiro", () => {
    expect(formatPrice(25000)).toBe("R$ 250");
    expect(formatPrice(9990)).toBe("R$ 99,90");
  });
});
