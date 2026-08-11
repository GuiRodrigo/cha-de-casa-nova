import { describe, expect, it } from "vitest";
import { filterGiftSections, flattenGifts } from "../gift-search";
import type { GiftSection, GiftView } from "../gift-types";

function gift(over: Partial<GiftView>): GiftView {
  return {
    id: "g1", name: "Presente", description: null, imageUrl: null,
    priceCents: null, storeUrl: null, categoryId: "c1",
    myQuantity: 0, maxSelectable: 1, ...over,
  };
}

const SECOES: GiftSection[] = [
  {
    id: "c1", title: "Cozinha e preparo", icon: "🍳",
    gifts: [
      gift({ id: "g1", name: "Tábua de corte" }),
      gift({ id: "g2", name: "Chaleira" }),
    ],
  },
  {
    id: "c2", title: "Banheiro", icon: "🛁",
    gifts: [gift({ id: "g3", name: "Saboneteira", categoryId: "c2" })],
  },
];

describe("filterGiftSections", () => {
  it("consulta vazia devolve tudo", () => {
    const r = filterGiftSections(SECOES, { query: "", categoryId: null });
    expect(r).toHaveLength(2);
    expect(flattenGifts(r)).toHaveLength(3);
  });

  it("busca ignora acento e caixa", () => {
    const r = filterGiftSections(SECOES, { query: "TABUA", categoryId: null });
    expect(flattenGifts(r).map((g) => g.id)).toEqual(["g1"]);
  });

  it("busca casa pedaço no meio do nome", () => {
    const r = filterGiftSections(SECOES, { query: "bonet", categoryId: null });
    expect(flattenGifts(r).map((g) => g.id)).toEqual(["g3"]);
  });

  it("seção que fica sem item some do resultado", () => {
    const r = filterGiftSections(SECOES, { query: "chaleira", categoryId: null });
    expect(r).toHaveLength(1);
    expect(r[0].id).toBe("c1");
  });

  it("filtro de categoria restringe às seções daquela categoria", () => {
    const r = filterGiftSections(SECOES, { query: "", categoryId: "c2" });
    expect(r).toHaveLength(1);
    expect(r[0].title).toBe("Banheiro");
  });

  it("categoria e busca combinam", () => {
    const r = filterGiftSections(SECOES, { query: "chaleira", categoryId: "c2" });
    expect(r).toHaveLength(0);
  });

  it("busca só com espaços é tratada como vazia", () => {
    const r = filterGiftSections(SECOES, { query: "   ", categoryId: null });
    expect(flattenGifts(r)).toHaveLength(3);
  });
});
