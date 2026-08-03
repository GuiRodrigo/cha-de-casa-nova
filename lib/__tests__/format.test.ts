import { describe, expect, it } from "vitest";
import {
  formatDateUpper, formatDayMonth, formatFullDate,
  formatPrice, formatTime, normalizeName,
} from "../format";

describe("normalizeName", () => {
  it("trim, minúsculas, sem acentos, espaços colapsados", () => {
    expect(normalizeName("  João  Câmara ")).toBe("joao camara");
    expect(normalizeName("ANA")).toBe("ana");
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
