import { describe, expect, it } from "vitest";
import { mapSelectedGifts } from "../guest-data";

type Row = Parameters<typeof mapSelectedGifts>[0][number];

function row(over: Partial<NonNullable<Row["gifts"]>> & { quantity?: number } = {}): Row {
  const { quantity = 1, ...gift } = over;
  return {
    quantity,
    gifts: { id: "g1", name: "Presente", is_active: true, sort_order: 0, ...gift },
  };
}

describe("mapSelectedGifts", () => {
  it("devolve id, nome e quantidade do presente", () => {
    expect(mapSelectedGifts([row({ id: "a", name: "Rodo", quantity: 2 })])).toEqual([
      { id: "a", name: "Rodo", quantity: 2 },
    ]);
  });

  it("descarta a seleção cujo presente sumiu (embed nulo)", () => {
    expect(mapSelectedGifts([{ quantity: 1, gifts: null }])).toEqual([]);
  });

  it("por padrão esconde presente inativo, como a grade faz", () => {
    const out = mapSelectedGifts([
      row({ id: "a", name: "Ativo" }),
      row({ id: "b", name: "Desativado", is_active: false }),
    ]);
    expect(out.map((g) => g.id)).toEqual(["a"]);
  });

  it("com incluirInativos mantém o inativo, para o resumo poder removê-lo", () => {
    const out = mapSelectedGifts(
      [row({ id: "a", name: "Ativo" }), row({ id: "b", name: "Desativado", is_active: false })],
      { incluirInativos: true }
    );
    expect(out.map((g) => g.id)).toEqual(["a", "b"]);
  });

  it("ordena por sort_order, depois nome, depois id", () => {
    const out = mapSelectedGifts([
      row({ id: "z", name: "Xícara", sort_order: 2 }),
      row({ id: "c", name: "Aspirador", sort_order: 1 }),
      row({ id: "b", name: "Aspirador", sort_order: 1 }),
      row({ id: "a", name: "Ábajur", sort_order: 1 }),
    ]);
    expect(out.map((g) => g.id)).toEqual(["a", "b", "c", "z"]);
  });

  it("é determinística: a mesma entrada em outra ordem dá a mesma saída", () => {
    const rows = [
      row({ id: "b", name: "Panela", sort_order: 1 }),
      row({ id: "a", name: "Toalha", sort_order: 0 }),
      row({ id: "c", name: "Copo", sort_order: 1 }),
    ];
    const direto = mapSelectedGifts(rows);
    const invertido = mapSelectedGifts([...rows].reverse());
    expect(invertido).toEqual(direto);
    expect(direto.map((g) => g.id)).toEqual(["a", "c", "b"]);
  });

  it("não muta o array recebido", () => {
    const rows = [row({ id: "b", sort_order: 1 }), row({ id: "a", sort_order: 0 })];
    mapSelectedGifts(rows);
    expect(rows.map((r) => r.gifts!.id)).toEqual(["b", "a"]);
  });
});
