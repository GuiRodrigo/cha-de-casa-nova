import { describe, expect, it } from "vitest";
import { computeGiftAvailability } from "../guest-data";

type GiftRow = Parameters<typeof computeGiftAvailability>[0][number];

function gift(over: Partial<GiftRow>): GiftRow {
  return {
    id: "g1", category_id: null, name: "Presente", description: null,
    image_url: null, price_cents: null, store_url: null,
    total_limit: 1, max_per_guest: 1, is_active: true, sort_order: 0,
    created_at: "", updated_at: "", ...over,
  } as GiftRow;
}

const ME = "me";

describe("computeGiftAvailability", () => {
  it("presente livre aparece com maxSelectable = min(max_per_guest, restante)", () => {
    const v = computeGiftAvailability([gift({ total_limit: 3, max_per_guest: 2 })], [], ME);
    expect(v).toHaveLength(1);
    expect(v[0].myQuantity).toBe(0);
    expect(v[0].maxSelectable).toBe(2);
  });
  it("esgotado por outros some", () => {
    const v = computeGiftAvailability(
      [gift({ total_limit: 2 })],
      [{ gift_id: "g1", guest_id: "a", quantity: 1 }, { gift_id: "g1", guest_id: "b", quantity: 1 }],
      ME
    );
    expect(v).toHaveLength(0);
  });
  it("esgotado mas meu continua visível para desfazer", () => {
    const v = computeGiftAvailability(
      [gift({ total_limit: 2, max_per_guest: 2 })],
      [{ gift_id: "g1", guest_id: ME, quantity: 1 }, { gift_id: "g1", guest_id: "b", quantity: 1 }],
      ME
    );
    expect(v).toHaveLength(1);
    expect(v[0].myQuantity).toBe(1);
    expect(v[0].maxSelectable).toBe(1);
  });
  it("stepper limitado pelo restante global", () => {
    const v = computeGiftAvailability(
      [gift({ total_limit: 3, max_per_guest: 3 })],
      [{ gift_id: "g1", guest_id: "b", quantity: 2 }],
      ME
    );
    expect(v[0].maxSelectable).toBe(1);
  });
  it("inativo some mesmo sendo meu", () => {
    const v = computeGiftAvailability(
      [gift({ is_active: false })],
      [{ gift_id: "g1", guest_id: ME, quantity: 1 }],
      ME
    );
    expect(v).toHaveLength(0);
  });
});
