import "server-only";
import { redirect } from "next/navigation";
import type { Database } from "./supabase/types";
import { createAdminClient } from "./supabase/admin";
import { getSessionInviteId } from "./session";
import { isPreviewActive } from "./preview";
import { makePreviewInvite } from "./preview-core";
import type { GiftSection, GiftView } from "./gift-types";
export type { GiftSection, GiftView } from "./gift-types";

export type GuestRow = Database["public"]["Tables"]["guests"]["Row"];
export type SettingsRow = Database["public"]["Tables"]["settings"]["Row"];
type GiftRow = Database["public"]["Tables"]["gifts"]["Row"];
type SelectionSlice = Pick<
  Database["public"]["Tables"]["gift_selections"]["Row"],
  "gift_id" | "group_id" | "quantity"
>;

export function computeGiftAvailability(
  gifts: GiftRow[],
  selections: SelectionSlice[],
  groupId: string
): GiftView[] {
  const views: GiftView[] = [];
  for (const g of gifts) {
    if (!g.is_active) continue;
    const sel = selections.filter((s) => s.gift_id === g.id);
    const taken = sel.reduce((sum, s) => sum + s.quantity, 0);
    const mine = sel.find((s) => s.group_id === groupId)?.quantity ?? 0;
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
      maxSelectable: Math.min(g.max_per_group, mine + Math.max(remaining, 0)),
    });
  }
  return views;
}

export async function requireInvite(loginDestino?: "presentes"): Promise<{
  invite: { id: string; name: string };
  members: GuestRow[];
  isPreview: boolean;
}> {
  const entry = loginDestino === "presentes" ? "/?destino=presentes" : "/";
  const inviteId = await getSessionInviteId();
  if (!inviteId) {
    if (await isPreviewActive()) {
      const preview = makePreviewInvite();
      return { ...preview, isPreview: true };
    }
    redirect(entry);
  }
  const supabase = createAdminClient();
  const { data: group } = await supabase
    .from("guest_groups").select("id, name").eq("id", inviteId).maybeSingle();
  if (!group) redirect(entry);
  const { data: members } = await supabase
    .from("guests").select("*").eq("group_id", group.id).order("created_at");
  return { invite: { id: group.id, name: group.name }, members: members ?? [], isPreview: false };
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

export async function getGiftSections(groupId: string): Promise<GiftSection[]> {
  const supabase = createAdminClient();
  const [gifts, selections, categories] = await Promise.all([
    supabase.from("gifts").select("*").eq("is_active", true).order("sort_order").order("name"),
    supabase.from("gift_selections").select("gift_id, group_id, quantity"),
    supabase.from("gift_categories").select("*").order("sort_order").order("name"),
  ]);
  const views = computeGiftAvailability(gifts.data ?? [], selections.data ?? [], groupId);
  const cats = categories.data ?? [];
  if (cats.length === 0) return views.length ? [{ id: null, title: null, icon: null, gifts: views }] : [];
  const sections: GiftSection[] = cats.map((c) => ({
    id: c.id,
    title: c.name,
    icon: c.icon,
    gifts: views.filter((v) => v.categoryId === c.id),
  }));
  const known = new Set(cats.map((c) => c.id));
  const rest = views.filter((v) => !v.categoryId || !known.has(v.categoryId));
  if (rest.length) sections.push({ id: null, title: "Outros", icon: null, gifts: rest });
  return sections.filter((s) => s.gifts.length > 0);
}

export type SelectedGift = { id: string; name: string; quantity: number };

type SelectedGiftRow = { id: string; name: string; is_active: boolean; sort_order: number };
type SelectionWithGift = { quantity: number; gifts: SelectedGiftRow | null };

/**
 * Regra do `incluirInativos` (decidida na revisão final da branch):
 *
 * Por padrão as seleções de presente DESATIVADO pelo admin não contam. Sem
 * isso, `/presenca` (o `giftCount` que decide se o painel de recusa aparece) e
 * `/confirmacao` mostrariam um item que `/presentes` e a prévia da home
 * escondem — `getGiftSections` filtra `is_active` e `computeGiftAvailability`
 * descarta inativo mesmo sendo do próprio convite.
 *
 * `/presentes/resumo` é a exceção e passa `incluirInativos`: é a única tela
 * cujo propósito é EDITAR. Se o item desativado sumisse dali, a seleção ficaria
 * órfã no banco — ainda contada pelo admin, sem nenhuma forma de o convidado
 * removê-la (a RPC `unselect_gift` apaga incondicionalmente, então o botão
 * funciona). Uma tela de edição precisa mostrar tudo o que dá para editar.
 *
 * A ordenação é feita aqui, e não no banco, porque o critério vive no embed
 * (`gifts.sort_order`): sem ela a ordem seria a que o Postgres devolvesse e
 * poderia mudar entre dois renders da mesma tela. É o mesmo critério de
 * `getGiftSections` (`sort_order`, depois `name`), com o id como desempate
 * final para a ordem ser totalmente determinística.
 */
export function mapSelectedGifts(
  rows: SelectionWithGift[],
  { incluirInativos = false }: { incluirInativos?: boolean } = {}
): SelectedGift[] {
  return rows
    .filter((s): s is { quantity: number; gifts: SelectedGiftRow } =>
      s.gifts !== null && (incluirInativos || s.gifts.is_active)
    )
    .sort(
      (a, b) =>
        a.gifts.sort_order - b.gifts.sort_order ||
        a.gifts.name.localeCompare(b.gifts.name, "pt-BR") ||
        a.gifts.id.localeCompare(b.gifts.id)
    )
    .map((s) => ({ id: s.gifts.id, name: s.gifts.name, quantity: s.quantity }));
}

export async function getSelectedGifts(
  groupId: string,
  opts?: { incluirInativos?: boolean }
): Promise<SelectedGift[]> {
  const { data } = await createAdminClient()
    .from("gift_selections")
    .select("quantity, gifts(id, name, is_active, sort_order)")
    .eq("group_id", groupId);
  return mapSelectedGifts(data ?? [], opts);
}

const PREVIEW_SIZE = 4;

/** Home: mostra o que o convite escolheu; se não escolheu nada, uma amostra do que existe. */
export async function getGiftPreview(
  groupId: string
): Promise<{ chosen: GiftView[]; sample: GiftView[]; total: number }> {
  const sections = await getGiftSections(groupId);
  const all = sections.flatMap((s) => s.gifts);
  const chosen = all.filter((g) => g.myQuantity > 0).slice(0, PREVIEW_SIZE);
  const sample = chosen.length > 0 ? [] : all.slice(0, PREVIEW_SIZE);
  return { chosen, sample, total: all.length };
}
