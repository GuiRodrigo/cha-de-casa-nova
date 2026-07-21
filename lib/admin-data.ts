import "server-only";
import { redirect } from "next/navigation";
import { isAdminSessionValid } from "./admin-session";
import type { GuestRow } from "./guest-data";
import type { Database } from "./supabase/types";
import { createAdminClient } from "./supabase/admin";

type GiftRowDb = Database["public"]["Tables"]["gifts"]["Row"];
type CategoryRow = Database["public"]["Tables"]["gift_categories"]["Row"];
export type { GiftRowDb, CategoryRow };

export async function requireAdmin(): Promise<void> {
  if (!(await isAdminSessionValid())) redirect("/admin");
}

export type ActivityEvent = { at: string; text: string };

type SelectionActivity = { guestName: string; giftName: string; quantity: number; updatedAt: string };

export function buildActivity(guests: GuestRow[], selections: SelectionActivity[]): ActivityEvent[] {
  const events: ActivityEvent[] = [];
  for (const g of guests) {
    if (g.confirmed_at) events.push({ at: g.confirmed_at, text: `${g.name} confirmou presença` });
    if (g.declined_at) events.push({ at: g.declined_at, text: `${g.name} não vai poder ir` });
  }
  for (const s of selections) {
    events.push({
      at: s.updatedAt,
      text: `${s.guestName} escolheu ${s.giftName}${s.quantity > 1 ? ` ×${s.quantity}` : ""}`,
    });
  }
  return events.sort((a, b) => (a.at < b.at ? 1 : -1)).slice(0, 20);
}

export type AdminGiftSummary = {
  id: string;
  name: string;
  totalLimit: number;
  taken: number;
  isActive: boolean;
  choosers: { name: string; quantity: number }[];
};

export type DashboardData = {
  counts: { confirmed: number; declined: number; pending: number };
  byState: { confirmed: GuestRow[]; declined: GuestRow[]; pending: GuestRow[] };
  gifts: AdminGiftSummary[];
  activity: ActivityEvent[];
};

export async function getDashboard(): Promise<DashboardData> {
  const supabase = createAdminClient();
  const [guestsRes, giftsRes, selectionsRes] = await Promise.all([
    supabase.from("guests").select("*").order("name"),
    supabase.from("gifts").select("*").order("sort_order").order("name"),
    supabase.from("gift_selections").select("gift_id, quantity, updated_at, guests(name), gifts(name)"),
  ]);
  const guests = guestsRes.data ?? [];
  const gifts = giftsRes.data ?? [];
  const selections = selectionsRes.data ?? [];

  const confirmed = guests.filter((g) => g.confirmed_at);
  const declined = guests.filter((g) => !g.confirmed_at && g.declined_at);
  const pending = guests.filter((g) => !g.confirmed_at && !g.declined_at);

  const giftSummaries: AdminGiftSummary[] = gifts.map((g) => {
    const sel = selections.filter((s) => s.gift_id === g.id);
    return {
      id: g.id,
      name: g.name,
      totalLimit: g.total_limit,
      taken: sel.reduce((sum, s) => sum + s.quantity, 0),
      isActive: g.is_active,
      choosers: sel
        .filter((s) => s.guests)
        .map((s) => ({ name: s.guests!.name, quantity: s.quantity })),
    };
  });

  const activity = buildActivity(
    guests,
    selections
      .filter((s) => s.guests && s.gifts)
      .map((s) => ({
        guestName: s.guests!.name,
        giftName: s.gifts!.name,
        quantity: s.quantity,
        updatedAt: s.updated_at,
      }))
  );

  return {
    counts: { confirmed: confirmed.length, declined: declined.length, pending: pending.length },
    byState: { confirmed, declined, pending },
    gifts: giftSummaries,
    activity,
  };
}

export async function getGuestsGrouped(): Promise<{
  groups: { id: string | null; name: string; guests: GuestRow[] }[];
}> {
  const supabase = createAdminClient();
  const [guestsRes, groupsRes] = await Promise.all([
    supabase.from("guests").select("*").order("name"),
    supabase.from("guest_groups").select("*").order("name"),
  ]);
  const guests = guestsRes.data ?? [];
  const groups = (groupsRes.data ?? []).map((gr) => ({
    id: gr.id as string | null,
    name: gr.name,
    guests: guests.filter((g) => g.group_id === gr.id),
  }));
  const ungrouped = guests.filter((g) => !g.group_id);
  if (ungrouped.length) groups.push({ id: null, name: "Sem grupo", guests: ungrouped });
  return { groups };
}

export async function getGuest(id: string): Promise<GuestRow | null> {
  const { data } = await createAdminClient().from("guests").select("*").eq("id", id).maybeSingle();
  return data;
}

export async function getGroups(): Promise<{ id: string; name: string }[]> {
  const { data } = await createAdminClient().from("guest_groups").select("id, name").order("name");
  return data ?? [];
}

export type Convite = { id: string; name: string; guests: GuestRow[] };

export async function getConvites(): Promise<Convite[]> {
  const supabase = createAdminClient();
  const [groupsRes, guestsRes] = await Promise.all([
    supabase.from("guest_groups").select("*").order("name"),
    supabase.from("guests").select("*").order("name"),
  ]);
  const guests = guestsRes.data ?? [];
  return (groupsRes.data ?? []).map((gr) => ({
    id: gr.id,
    name: gr.name,
    guests: guests.filter((g) => g.group_id === gr.id),
  }));
}

export async function getConvite(id: string): Promise<Convite | null> {
  const supabase = createAdminClient();
  const { data: group } = await supabase.from("guest_groups").select("*").eq("id", id).maybeSingle();
  if (!group) return null;
  const { data: guests } = await supabase.from("guests").select("*").eq("group_id", id).order("created_at");
  return { id: group.id, name: group.name, guests: guests ?? [] };
}

export async function getAllGuestPhones(): Promise<{ id: string; name: string; phone: string }[]> {
  const { data } = await createAdminClient().from("guests").select("id, name, phone");
  return data ?? [];
}

export type AdminGiftRow = GiftRowDb & { taken: number };

export async function getGiftsAdmin(): Promise<{
  sections: { title: string | null; gifts: AdminGiftRow[] }[];
}> {
  const supabase = createAdminClient();
  const [giftsRes, categoriesRes, selectionsRes] = await Promise.all([
    supabase.from("gifts").select("*").order("sort_order").order("name"),
    supabase.from("gift_categories").select("*").order("sort_order").order("name"),
    supabase.from("gift_selections").select("gift_id, quantity"),
  ]);
  const selections = selectionsRes.data ?? [];
  const withTaken = (giftsRes.data ?? []).map((g) => ({
    ...g,
    taken: selections.filter((s) => s.gift_id === g.id).reduce((sum, s) => sum + s.quantity, 0),
  }));
  const cats = categoriesRes.data ?? [];
  const known = new Set(cats.map((c) => c.id));
  const sections: { title: string | null; gifts: AdminGiftRow[] }[] = cats.map((c) => ({
    title: c.name,
    gifts: withTaken.filter((g) => g.category_id === c.id),
  }));
  const rest = withTaken.filter((g) => !g.category_id || !known.has(g.category_id));
  if (rest.length) sections.push({ title: cats.length ? "Sem categoria" : null, gifts: rest });
  return { sections: sections.filter((s) => s.gifts.length > 0) };
}

export async function getGift(id: string): Promise<GiftRowDb | null> {
  const { data } = await createAdminClient().from("gifts").select("*").eq("id", id).maybeSingle();
  return data;
}

export async function getCategories(): Promise<CategoryRow[]> {
  const { data } = await createAdminClient()
    .from("gift_categories").select("*").order("sort_order").order("name");
  return data ?? [];
}
