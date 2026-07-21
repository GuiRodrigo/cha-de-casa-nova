"use server";

import { redirect } from "next/navigation";
import { normalizeName, normalizePhone } from "@/lib/format";
import { requireGuest } from "@/lib/guest-data";
import { createSession, destroySession, getSessionGuestId } from "@/lib/session";
import { disablePreview, isPreviewActive } from "@/lib/preview";
import { createAdminClient } from "@/lib/supabase/admin";

export type LoginState = { error: string | null };

export async function login(_prev: LoginState, formData: FormData): Promise<LoginState> {
  const name = String(formData.get("name") ?? "");
  const phone = normalizePhone(String(formData.get("phone") ?? ""));
  if (normalizeName(name).length < 2 || phone.length < 10) {
    return { error: "Preencha seu nome completo e o telefone com DDD." };
  }
  const supabase = createAdminClient();
  const { data, error } = await supabase.from("guests").select("id, name").eq("phone", phone);
  if (error) return { error: "Algo deu errado. Tente de novo em instantes." };
  const match = data?.find((g) => normalizeName(g.name) === normalizeName(name));
  if (!match) return { error: "Não encontramos seu convite. Confira o nome e o telefone." };
  await createSession(match.id);
  redirect("/convite");
}

export async function saveAttendance(confirmedIds: string[]): Promise<void> {
  const { group, isPreview } = await requireGuest();
  const valid = new Set(group.map((g) => g.id));
  const confirmed = confirmedIds.filter((id) => valid.has(id));
  if (isPreview) redirect(confirmed.length > 0 ? "/presentes" : "/confirmacao");
  const now = new Date().toISOString();
  const supabase = createAdminClient();
  for (const member of group) {
    const isConfirmed = confirmed.includes(member.id);
    const patch = isConfirmed
      ? { confirmed_at: now, declined_at: null }
      : { confirmed_at: null, declined_at: now };
    const { error } = await supabase.from("guests").update(patch).eq("id", member.id);
    if (error) throw new Error("Falha ao salvar presença");
    if (!isConfirmed) {
      const { error: delError } = await supabase
        .from("gift_selections")
        .delete()
        .eq("guest_id", member.id);
      if (delError) throw new Error("Falha ao salvar presença");
    }
  }
  redirect(confirmed.length > 0 ? "/presentes" : "/confirmacao");
}

export type SetGiftResult =
  | { ok: true }
  | { ok: false; error: "sold_out" | "unavailable" | "generic" };

export async function setGift(giftId: string, quantity: number): Promise<SetGiftResult> {
  const { guest, isPreview } = await requireGuest();
  if (!Number.isInteger(quantity) || quantity < 0) return { ok: false, error: "generic" };
  if (isPreview) return { ok: true };
  const supabase = createAdminClient();
  const { error } =
    quantity === 0
      ? await supabase.rpc("unselect_gift", { p_guest_id: guest.id, p_gift_id: giftId })
      : await supabase.rpc("select_gift", { p_guest_id: guest.id, p_gift_id: giftId, p_quantity: quantity });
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
  const wasPreview = !(await getSessionGuestId()) && (await isPreviewActive());
  await destroySession();
  await disablePreview();
  redirect(wasPreview ? "/admin/resumo" : "/");
}
