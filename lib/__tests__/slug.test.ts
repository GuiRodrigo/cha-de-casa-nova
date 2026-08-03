import { describe, expect, it } from "vitest";
import { generateSlug, isValidSlug, SLUG_LENGTH } from "../slug";

describe("generateSlug", () => {
  it("gera 8 caracteres do alfabeto sem ambíguos", () => {
    const s = generateSlug();
    expect(s).toHaveLength(SLUG_LENGTH);
    expect(isValidSlug(s)).toBe(true);
    expect(s).not.toMatch(/[il o01]/);
  });
  it("é determinístico com random injetado", () => {
    expect(generateSlug(() => 0)).toBe("aaaaaaaa");
    expect(generateSlug(() => 0.999999)).toBe("99999999");
  });
});

describe("isValidSlug", () => {
  it("aceita só o alfabeto na largura exata", () => {
    expect(isValidSlug("abcd2345")).toBe(true);
    expect(isValidSlug("abcd234")).toBe(false);
    expect(isValidSlug("abcd23450")).toBe(false);
    expect(isValidSlug("ABCD2345")).toBe(false);
    expect(isValidSlug("abcd234l")).toBe(false);
    expect(isValidSlug("")).toBe(false);
  });
});
