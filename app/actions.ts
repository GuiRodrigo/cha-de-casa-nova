"use server";

import { redirect } from "next/navigation";
import { requireInvite } from "@/lib/guest-data";
import { createInviteSession, destroySession, getSessionInviteId } from "@/lib/session";
import { resolveDestino, searchInviteMatches, type InviteMatch } from "@/lib/invite-search";
import { disablePreview, isPreviewActive } from "@/lib/preview";
import { createAdminClient } from "@/lib/supabase/admin";

export type GiftsOnDecline = "manter" | "liberar";

export async function saveAttendance(
  confirmedIds: string[],
  giftsOnDecline: GiftsOnDecline = "manter"
): Promise<void> {
  const { invite, members, isPreview } = await requireInvite();
  const valid = new Set(members.map((g) => g.id));
  const confirmed = confirmedIds.filter((id) => valid.has(id));
  if (isPreview) redirect("/confirmacao");
  const now = new Date().toISOString();
  const supabase = createAdminClient();
  for (const member of members) {
    const isConfirmed = confirmed.includes(member.id);
    const patch = isConfirmed
      ? { confirmed_at: now, declined_at: null }
      : { confirmed_at: null, declined_at: now };
    const { error } = await supabase.from("guests").update(patch).eq("id", member.id);
    if (error) throw new Error("Falha ao salvar presença");
  }
  // Recusa total só libera os presentes quando o convidado pediu para liberar.
  if (confirmed.length === 0 && giftsOnDecline === "liberar") {
    const { error } = await supabase.from("gift_selections").delete().eq("group_id", invite.id);
    if (error) throw new Error("Falha ao salvar presença");
  }
  redirect("/confirmacao");
}

export type SetGiftResult =
  | { ok: true }
  | { ok: false; error: "sold_out" | "unavailable" | "generic" };

export async function setGift(giftId: string, quantity: number): Promise<SetGiftResult> {
  const { invite, isPreview } = await requireInvite();
  if (!Number.isInteger(quantity) || quantity < 0) return { ok: false, error: "generic" };
  if (isPreview) return { ok: true };
  const supabase = createAdminClient();
  const { error } =
    quantity === 0
      ? await supabase.rpc("unselect_gift", { p_group_id: invite.id, p_gift_id: giftId })
      : await supabase.rpc("select_gift", { p_group_id: invite.id, p_gift_id: giftId, p_quantity: quantity });
  if (error) {
    const msg = error.message ?? "";
    if (msg.includes("gift_sold_out")) return { ok: false, error: "sold_out" };
    if (msg.includes("gift_inactive") || msg.includes("gift_not_found")) {
      return { ok: false, error: "unavailable" };
    }
    return { ok: false, error: "generic" };
  }
  return { ok: true };
}

export async function logout(): Promise<void> {
  const wasPreview = !(await getSessionInviteId()) && (await isPreviewActive());
  await destroySession();
  await disablePreview();
  redirect(wasPreview ? "/admin/resumo" : "/");
}

export async function searchGuests(query: string): Promise<InviteMatch[]> {
  const { data } = await createAdminClient().from("guests").select("id, name, group_id");
  return searchInviteMatches(data ?? [], query);
}

export async function enterInviteByGuest(
  guestId: string,
  destino?: string
): Promise<{ error: string } | undefined> {
  const { data } = await createAdminClient()
    .from("guests")
    .select("group_id")
    .eq("id", guestId)
    .maybeSingle();
  if (!data) return { error: "Não encontramos mais esse convite. Tente buscar de novo." };
  await createInviteSession(data.group_id);
  redirect(resolveDestino(destino));
}
