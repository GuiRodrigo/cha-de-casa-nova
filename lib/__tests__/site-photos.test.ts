import { describe, expect, it } from "vitest";
import { CROP_TARGETS, type PhotoSlot } from "../image-crop";
import { PHOTO_GROUPS, SLOT_COLUMNS, isPhotoSlot, pickPhotoSources } from "../site-photos";

const SLOTS = Object.keys(CROP_TARGETS) as PhotoSlot[];

describe("SLOT_COLUMNS", () => {
  it("mapeia todo slot declarado em CROP_TARGETS", () => {
    for (const slot of SLOTS) expect(SLOT_COLUMNS[slot], slot).toBeDefined();
  });

  it("dá a cada coluna um dono único — nenhum arquivo é compartilhado entre slots", () => {
    const todas = SLOTS.flatMap((s) => [SLOT_COLUMNS[s].url, SLOT_COLUMNS[s].source]);
    expect(new Set(todas).size).toBe(todas.length);
  });

  it("preserva as colunas legadas como a variante desktop", () => {
    expect(SLOT_COLUMNS["hero-desktop"].url).toBe("hero_image_url");
    expect(SLOT_COLUMNS["home-desktop"].url).toBe("home_image_url");
    expect(SLOT_COLUMNS.favicon.url).toBe("favicon_url");
  });
});

describe("isPhotoSlot", () => {
  it("aceita os slots reais", () => {
    for (const slot of SLOTS) expect(isPhotoSlot(slot), slot).toBe(true);
  });

  it("recusa qualquer outra coisa", () => {
    for (const lixo of ["", "hero", "hero_image_url", "__proto__", "toString"]) {
      expect(isPhotoSlot(lixo), lixo).toBe(false);
    }
  });
});

describe("pickPhotoSources", () => {
  it("usa cada variante na sua tela quando as duas existem", () => {
    expect(pickPhotoSources("m.webp", "d.webp")).toEqual({ mobile: "m.webp", desktop: "d.webp" });
  });

  it("cai na de desktop quando não há versão de celular", () => {
    expect(pickPhotoSources(null, "d.webp")).toEqual({ mobile: "d.webp", desktop: "d.webp" });
  });

  it("cai na de celular quando não há versão de desktop", () => {
    expect(pickPhotoSources("m.webp", null)).toEqual({ mobile: "m.webp", desktop: "m.webp" });
  });

  it("devolve vazio quando não há foto nenhuma", () => {
    expect(pickPhotoSources(null, null)).toEqual({ mobile: null, desktop: null });
  });
});

describe("PHOTO_GROUPS", () => {
  it("agrupa capa e home, cada um com seus dois slots", () => {
    expect(PHOTO_GROUPS).toHaveLength(2);
    expect(PHOTO_GROUPS.map((g) => g.mobile)).toEqual(["hero-mobile", "home-mobile"]);
    expect(PHOTO_GROUPS.map((g) => g.desktop)).toEqual(["hero-desktop", "home-desktop"]);
  });
});
