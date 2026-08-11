import type { GiftSection, GiftView } from "./gift-types";
import { normalizeText } from "./text";

export type GiftFilter = { query: string; categoryId: string | null };

export function filterGiftSections(sections: GiftSection[], filter: GiftFilter): GiftSection[] {
  const q = normalizeText(filter.query);
  return sections
    .filter((s) => filter.categoryId === null || s.id === filter.categoryId)
    .map((s) => (q ? { ...s, gifts: s.gifts.filter((g) => normalizeText(g.name).includes(q)) } : s))
    .filter((s) => s.gifts.length > 0);
}

export function flattenGifts(sections: GiftSection[]): GiftView[] {
  return sections.flatMap((s) => s.gifts);
}
