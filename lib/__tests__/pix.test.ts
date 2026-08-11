import { describe, expect, it } from "vitest";
import { buildPixPayload, crc16, normalizePixKey, sanitizePixText } from "../pix";

const DADOS = { key: "31999999999", name: "Guilherme Rodrigo", city: "Contagem" };

/**
 * Percorre o BR Code como o app do banco faz: sobre BYTES, com o tamanho
 * declarado de cada campo. Se algum tamanho estiver contado em code units, a
 * leitura desanda no primeiro campo multibyte e os ids seguintes viram lixo.
 */
function camposPorByte(payload: string): Record<string, string> {
  const bytes = new TextEncoder().encode(payload);
  const decoder = new TextDecoder();
  const campos: Record<string, string> = {};
  let i = 0;
  while (i < bytes.length) {
    const id = decoder.decode(bytes.subarray(i, i + 2));
    const tamanho = Number(decoder.decode(bytes.subarray(i + 2, i + 4)));
    if (!/^\d{2}$/.test(id) || Number.isNaN(tamanho)) {
      throw new Error(`campo ilegível na posição ${i}: id=${id}`);
    }
    campos[id] = decoder.decode(bytes.subarray(i + 4, i + 4 + tamanho));
    i += 4 + tamanho;
  }
  if (i !== bytes.length) throw new Error("os tamanhos declarados não fecham com o payload");
  return campos;
}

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

describe("buildPixPayload com chave não-ASCII", () => {
  const ACENTUADA = { key: "joão@exemplo.com", name: "Guilherme Rodrigo", city: "Contagem" };

  it("a chave escolhida realmente tem mais bytes que code units", () => {
    // Guarda do próprio teste: sem isso ele passaria por acidente com chave ASCII.
    expect(new TextEncoder().encode(ACENTUADA.key).length).toBe(ACENTUADA.key.length + 1);
  });

  it("declara o tamanho da chave em bytes UTF-8", () => {
    const p = buildPixPayload(ACENTUADA)!;
    const bytes = new TextEncoder().encode(ACENTUADA.key).length;
    expect(p).toContain(`01${String(bytes).padStart(2, "0")}${ACENTUADA.key}`);
  });

  it("fecha todos os campos quando lido byte a byte", () => {
    const p = buildPixPayload(ACENTUADA)!;
    const campos = camposPorByte(p);
    // `Object.keys` põe "26", "52"… (índices numéricos) antes de "00": ordenamos.
    expect(Object.keys(campos).sort()).toEqual(["00", "26", "52", "53", "58", "59", "60", "62", "63"]);
    // O campo 26 é aninhado: GUI + chave, também medidos em bytes.
    expect(camposPorByte(campos["26"])).toEqual({
      "00": "br.gov.bcb.pix",
      "01": ACENTUADA.key,
    });
  });

  it("fecha com CRC coerente mesmo com byte multibyte no payload", () => {
    const p = buildPixPayload(ACENTUADA)!;
    expect(crc16(p.slice(0, -4))).toBe(p.slice(-4));
  });
});

describe("normalizePixKey", () => {
  const chaveDe = (raw: string, tipo: string) => {
    const r = normalizePixKey(raw, tipo);
    return r.ok ? r.key : null;
  };
  const erroDe = (raw: string, tipo: string) => {
    const r = normalizePixKey(raw, tipo);
    return r.ok ? null : r.error;
  };

  it("tira a máscara de CPF e de CNPJ", () => {
    expect(chaveDe("123.456.789-00", "cpf")).toBe("12345678900");
    expect(chaveDe("12.345.678/0001-90", "cnpj")).toBe("12345678000190");
  });

  it("recusa CPF e CNPJ com quantidade errada de dígitos", () => {
    expect(erroDe("123.456.789", "cpf")).toContain("11 dígitos");
    expect(erroDe("12.345.678/0001", "cnpj")).toContain("14 dígitos");
  });

  it("põe o código do país no celular e aceita quem já mandou com ele", () => {
    expect(chaveDe("(11) 99999-9999", "celular")).toBe("+5511999999999");
    expect(chaveDe("+55 11 99999-9999", "celular")).toBe("+5511999999999");
    // DDD 55 (Santa Maria) não pode ser confundido com o código do país.
    expect(chaveDe("(55) 9999-9999", "celular")).toBe("+555599999999");
  });

  it("recusa celular sem DDD", () => {
    expect(erroDe("99999999", "celular")).toContain("DDD");
  });

  it("recusa DDI estrangeiro em vez de reinterpretar como número brasileiro", () => {
    // Sem a guarda, os 11 dígitos de +1 415 555 0123 virariam +5514155550123:
    // outra chave, plausível, gravada sem aviso.
    expect(erroDe("+1 415 555 0123", "celular")).toContain("+55");
    expect(erroDe("+351 912 345 678", "celular")).toContain("+55");
    // O +55 escrito à mão continua passando.
    expect(chaveDe("+55 11 99999-9999", "celular")).toBe("+5511999999999");
  });

  it("aceita e-mail e recusa o que não é endereço", () => {
    expect(chaveDe("joão@exemplo.com", "email")).toBe("joão@exemplo.com");
    expect(erroDe("joao exemplo.com", "email")).toContain("e-mail");
    expect(erroDe("joao@exemplo", "email")).toContain("e-mail");
  });

  it("exige UUID na chave aleatória e grava em minúsculas", () => {
    expect(chaveDe("123E4567-E89B-12D3-A456-426614174000", "aleatoria")).toBe(
      "123e4567-e89b-12d3-a456-426614174000"
    );
    expect(erroDe("chave-qualquer", "aleatoria")).toContain("aleatória");
  });

  it("sem tipo informado, barra só o que vale para qualquer chave", () => {
    expect(chaveDe("qualquer-coisa", "")).toBe("qualquer-coisa");
    expect(erroDe("com espaço", "")).toContain("espaços");
  });

  it("recusa chave vazia, com caractere de controle ou longa demais", () => {
    expect(erroDe("   ", "")).toContain("Informe");
    expect(erroDe("chave\u0007ruim", "")).toContain("inválidos");
    expect(erroDe(`${"a".repeat(70)}@exemplo.com`, "email")).toContain("comprida");
  });

  it("a chave normalizada sempre cabe nos dois dígitos de tamanho do campo", () => {
    const r = normalizePixKey(`${"a".repeat(60)}@exemplo.com`, "email");
    expect(r.ok).toBe(true);
    const p = buildPixPayload({ ...DADOS, key: r.ok ? r.key : "" })!;
    expect(() => camposPorByte(p)).not.toThrow();
  });

  // O limite não é do campo 01 (que só estouraria em 95 bytes), é do campo 26
  // que o embrulha: 18 do GUI + 4 de cabeçalho + chave <= 99.
  it("aceita chave de exatamente 77 bytes e recusa a de 78", () => {
    const emailDe = (bytes: number) => `${"a".repeat(bytes - "@exemplo.com".length)}@exemplo.com`;
    const chave77 = emailDe(77);
    const chave78 = emailDe(78);
    expect(new TextEncoder().encode(chave77).length).toBe(77);
    expect(new TextEncoder().encode(chave78).length).toBe(78);

    expect(normalizePixKey(chave77, "email").ok).toBe(true);
    expect(normalizePixKey(chave78, "email").ok).toBe(false);
  });

  it("com 77 bytes o campo 26 fecha exatamente no teto de 99", () => {
    const chave77 = `${"a".repeat(77 - "@exemplo.com".length)}@exemplo.com`;
    const campos = camposPorByte(buildPixPayload({ ...DADOS, key: chave77 })!);
    expect(new TextEncoder().encode(campos["26"]).length).toBe(99);
    expect(camposPorByte(campos["26"])["01"]).toBe(chave77);
  });
});
