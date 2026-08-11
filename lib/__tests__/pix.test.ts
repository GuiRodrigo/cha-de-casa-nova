import { describe, expect, it } from "vitest";
import { buildPixPayload, crc16, sanitizePixText } from "../pix";

const DADOS = { key: "31999999999", name: "Guilherme Rodrigo", city: "Contagem" };

describe("crc16", () => {
  it("bate com o vetor de referência do CRC-16/CCITT-FALSE", () => {
    expect(crc16("123456789")).toBe("29B1");
  });
  it("devolve sempre quatro dígitos hexadecimais maiúsculos", () => {
    expect(crc16("a")).toMatch(/^[0-9A-F]{4}$/);
  });
});

describe("sanitizePixText", () => {
  it("remove acento e sobe para maiúsculas", () => {
    expect(sanitizePixText("São João", 25)).toBe("SAO JOAO");
  });
  it("corta no limite pedido", () => {
    expect(sanitizePixText("ABCDEFGHIJ", 4)).toBe("ABCD");
  });
  it("descarta pontuação", () => {
    expect(sanitizePixText("Maria-Luiza & Cia.", 25)).toBe("MARIALUIZA  CIA");
  });
});

describe("buildPixPayload", () => {
  it("começa com a versão e traz o GUI do PIX", () => {
    const p = buildPixPayload(DADOS)!;
    expect(p.startsWith("000201")).toBe(true);
    expect(p).toContain("br.gov.bcb.pix");
    expect(p).toContain(DADOS.key);
  });

  it("fecha com um CRC coerente com o próprio conteúdo", () => {
    const p = buildPixPayload(DADOS)!;
    expect(p.slice(-8, -4)).toBe("6304");
    expect(crc16(p.slice(0, -4))).toBe(p.slice(-4));
  });

  it("usa moeda 986 e país BR, sem campo de valor entre eles", () => {
    const p = buildPixPayload(DADOS)!;
    // O campo 54 (valor) ficaria exatamente entre 53 e 58; a concatenação
    // direta dos dois prova que ele não existe.
    expect(p).toContain("53039865802BR");
  });

  it("trunca nome em 25 e cidade em 15", () => {
    const p = buildPixPayload({
      key: "chave",
      name: "Nome Absurdamente Comprido De Recebedor",
      city: "Cidade Absurdamente Comprida",
    })!;
    expect(p).toContain("5925NOME ABSURDAMENTE COMPRID");
    expect(p).toContain("6015CIDADE ABSURDAM");
  });

  it("devolve null quando falta chave, nome ou cidade", () => {
    expect(buildPixPayload({ ...DADOS, key: "  " })).toBeNull();
    expect(buildPixPayload({ ...DADOS, name: "" })).toBeNull();
    expect(buildPixPayload({ ...DADOS, city: "" })).toBeNull();
  });
});
