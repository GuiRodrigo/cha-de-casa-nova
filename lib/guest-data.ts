import "server-only";
import { redirect } from "next/navigation";
import type { Database } from "./supabase/types";
import { createAdminClient } from "./supabase/admin";
import { getSessionGuestId } from "./session";
import { isPreviewActive } from "./preview";
import { makePreviewGuest } from "./preview-core";

export type GuestRow = Database["public"]["Tables"]["guests"]["Row"];
export type SettingsRow = Database["public"]["Tables"]["settings"]["Row"];
type GiftRow = Database["public"]["Tables"]["gifts"]["Row"];
type SelectionSlice = Pick<
  Database["public"]["Tables"]["gift_selections"]["Row"],
  "gift_id" | "guest_id" | "quantity"
>;

export type GiftView = {
  id: string;
  name: string;
  description: string | null;
  imageUrl: string | null;
  priceCents: number | null;
  storeUrl: string | null;
  categoryId: string | null;
  myQuantity: number;
  maxSelectable: number;
};

export type GiftSection = { title: string | null; gifts: GiftView[] };

export function computeGiftAvailability(
  gifts: GiftRow[],
  selections: SelectionSlice[],
  guestId: string
): GiftView[] {
  const views: GiftView[] = [];
  for (const g of gifts) {
    if (!g.is_active) continue;
    const sel = selections.filter((s) => s.gift_id === g.id);
    const taken = sel.reduce((sum, s) => sum + s.quantity, 0);
    const mine = sel.find((s) => s.guest_id === guestId)?.quantity ?? 0;
    const remaining = g.total_limit - taken;
    if (remaining <= 0 && mine === 0) continue;
    views.push({
      id: g.id,
      name: g.name,
      description: g.description,
      imageUrl: g.image_url,
      priceCents: g.price_cents,
      storeUrl: g.store_url,
      categoryId: g.category_id,
      myQuantity: mine,
      maxSelectable: Math.min(g.max_per_guest, mine + Math.max(remaining, 0)),
    });
  }
  return views;
}

export async function requireGuest(): Promise<{
  guest: GuestRow;
  group: GuestRow[];
  isPreview: boolean;
}> {
  const guestId = await getSessionGuestId();
  if (!guestId) {
    if (await isPreviewActive()) {
      const guest = makePreviewGuest();
      return { guest, group: [guest], isPreview: true };
    }
    redirect("/");
  }
  const supabase = createAdminClient();
  const { data: guest } = await supabase.from("guests").select("*").eq("id", guestId).maybeSingle();
  if (!guest) redirect("/");
  const { data: members } = await supabase
    .from("guests").select("*").eq("group_id", guest.group_id).order("created_at");
  const group: GuestRow[] = members
    ? [guest, ...members.filter((m) => m.id !== guest.id)]
    : [guest];
  return { guest, group, isPreview: false };
}

export async function getSettings(): Promise<SettingsRow | null> {
  const { data } = await createAdminClient().from("settings").select("*").eq("id", 1).maybeSingle();
  return data;
}

export function siteText(settings: SettingsRow | null, key: string): string | null {
  const texts = (settings?.site_texts ?? {}) as Record<string, unknown>;
  const v = texts[key];
  return typeof v === "string" && v.trim() ? v : null;
}

export async function getGiftSections(guestId: string): Promise<GiftSection[]> {
  const supabase = createAdminClient();
  const [gifts, selections, categories] = await Promise.all([
    supabase.from("gifts").select("*").eq("is_active", true).order("sort_order").order("name"),
    supabase.from("gift_selections").select("gift_id, guest_id, quantity"),
    supabase.from("gift_categories").select("*").order("sort_order").order("name"),
  ]);
  const views = computeGiftAvailability(gifts.data ?? [], selections.data ?? [], guestId);
  const cats = categories.data ?? [];
  if (cats.length === 0) return views.length ? [{ title: null, gifts: views }] : [];
  const sections: GiftSection[] = cats.map((c) => ({
    title: c.name,
    gifts: views.filter((v) => v.categoryId === c.id),
  }));
  const known = new Set(cats.map((c) => c.id));
  const rest = views.filter((v) => !v.categoryId || !known.has(v.categoryId));
  if (rest.length) sections.push({ title: "Outros", gifts: rest });
  return sections.filter((s) => s.gifts.length > 0);
}
