import { describe, expect, it } from "vitest";
import { buildActivity } from "../admin-data";

const guest = (over: Record<string, unknown>) => ({
  id: "g", group_id: null, name: "Ana", phone: "11900000000",
  confirmed_at: null, declined_at: null, created_at: "", updated_at: "", ...over,
});

describe("buildActivity", () => {
  it("mescla confirmações, recusas e escolhas por ordem desc", () => {
    const events = buildActivity(
      [
        guest({ name: "Ana", confirmed_at: "2026-07-20T10:00:00Z" }),
        guest({ id: "g2", name: "Bia", declined_at: "2026-07-20T12:00:00Z" }),
      ] as never,
      [{ guestName: "Ana", giftName: "Panela", quantity: 2, updatedAt: "2026-07-20T11:00:00Z" }]
    );
    expect(events.map((e) => e.text)).toEqual([
      "Bia não vai poder ir",
      "Ana escolheu Panela ×2",
      "Ana confirmou presença",
    ]);
    expect(events[0].at).toBe("2026-07-20T12:00:00Z");
  });
  it("quantidade 1 não mostra multiplicador e limita a 20 eventos", () => {
    const many = Array.from({ length: 25 }, (_, i) => ({
      guestName: `G${i}`, giftName: "X", quantity: 1,
      updatedAt: `2026-07-01T00:00:${String(i).padStart(2, "0")}Z`,
    }));
    const events = buildActivity([], many);
    expect(events).toHaveLength(20);
    expect(events[0].text).toBe("G24 escolheu X");
  });
});
