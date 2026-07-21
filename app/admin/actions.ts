"use server";

import { compare, hash } from "bcryptjs";
import { redirect } from "next/navigation";
import { createAdminSession, destroyAdminSession, isAdminSessionValid } from "@/lib/admin-session";
import { createAdminClient } from "@/lib/supabase/admin";
import { parsePriceToCents, validateGiftLimits, validateGuestInput } from "@/lib/admin-validate";
import { requireAdmin } from "@/lib/admin-data";
import { normalizePhone } from "@/lib/format";
import type { Database } from "@/lib/supabase/types";

export type AdminLoginState = { error: string | null };

export async function adminLogin(_prev: AdminLoginState, formData: FormData): Promise<AdminLoginState> {
  const password = String(formData.get("password") ?? "");
  const supabase = createAdminClient();
  const { data } = await supabase.from("settings").select("admin_password_hash").eq("id", 1).maybeSingle();
  const stored = data?.admin_password_hash;
  if (!stored) return { error: "Acesso ainda não configurado." };
  await new Promise((r) => setTimeout(r, 500));
  if (!(await compare(password, stored))) return { error: "Senha incorreta." };
  await createAdminSession();
  redirect("/admin/resumo");
}

export async function adminLogout(): Promise<void> {
  await destroyAdminSession();
  redirect("/admin");
}

export type PasswordState = { error: string | null; ok: boolean };

export async function changeAdminPassword(_prev: PasswordState, formData: FormData): Promise<PasswordState> {
  if (!(await isAdminSessionValid())) redirect("/admin");
  const current = String(formData.get("current") ?? "");
  const next = String(formData.get("next") ?? "");
  const confirm = String(formData.get("confirm") ?? "");
  if (next.length < 8) return { error: "A nova senha precisa de pelo menos 8 caracteres.", ok: false };
  if (next !== confirm) return { error: "A confirmação não confere.", ok: false };
  const supabase = createAdminClient();
  const { data } = await supabase.from("settings").select("admin_password_hash").eq("id", 1).maybeSingle();
  const stored = data?.admin_password_hash;
  if (!stored || !(await compare(current, stored))) return { error: "Senha atual incorreta.", ok: false };
  const { error } = await supabase
    .from("settings")
    .update({ admin_password_hash: await hash(next, 10) })
    .eq("id", 1);
  if (error) return { error: "Não deu certo. Tente de novo.", ok: false };
  return { error: null, ok: true };
}

export type SaveGuestState = { error: string | null };

export async function saveGuest(_prev: SaveGuestState, formData: FormData): Promise<SaveGuestState> {
  await requireAdmin();
  const id = String(formData.get("id") ?? "");
  const name = String(formData.get("name") ?? "").trim();
  const phone = normalizePhone(String(formData.get("phone") ?? ""));
  const groupChoice = String(formData.get("groupId") ?? "");
  const newGroupName = String(formData.get("newGroupName") ?? "").trim();
  const resetAnswer = formData.get("resetAnswer") === "on";

  const invalid = validateGuestInput(name, phone);
  if (invalid) return { error: invalid };

  const supabase = createAdminClient();

  let groupId: string | null = groupChoice || null;
  if (groupChoice === "__new__") {
    if (!newGroupName) return { error: "Dê um nome ao novo grupo." };
    const { data, error } = await supabase
      .from("guest_groups").insert({ name: newGroupName }).select("id").single();
    if (error || !data) return { error: "Não deu certo criar o grupo." };
    groupId = data.id;
  }

  const patch: Database["public"]["Tables"]["guests"]["Update"] = { name, phone, group_id: groupId };
  if (resetAnswer) {
    patch.confirmed_at = null;
    patch.declined_at = null;
  }

  const { error } = id
    ? await supabase.from("guests").update(patch).eq("id", id)
    : await supabase.from("guests").insert({ name, phone, group_id: groupId });
  if (error) return { error: "Não deu certo salvar. Tente de novo." };
  redirect("/admin/convidados");
}

export async function deleteGuest(formData: FormData): Promise<void> {
  await requireAdmin();
  const id = String(formData.get("id") ?? "");
  if (id) await createAdminClient().from("guests").delete().eq("id", id);
  redirect("/admin/convidados");
}

export async function saveGroup(formData: FormData): Promise<void> {
  await requireAdmin();
  const id = String(formData.get("id") ?? "");
  const name = String(formData.get("name") ?? "").trim();
  if (name) {
    const supabase = createAdminClient();
    if (id) await supabase.from("guest_groups").update({ name }).eq("id", id);
    else await supabase.from("guest_groups").insert({ name });
  }
  redirect("/admin/convidados");
}

export async function deleteGroup(formData: FormData): Promise<void> {
  await requireAdmin();
  const id = String(formData.get("id") ?? "");
  if (id) await createAdminClient().from("guest_groups").delete().eq("id", id);
  redirect("/admin/convidados");
}

export type SaveGiftState = { error: string | null };

export async function saveGift(_prev: SaveGiftState, formData: FormData): Promise<SaveGiftState> {
  await requireAdmin();
  const id = String(formData.get("id") ?? "");
  const name = String(formData.get("name") ?? "").trim();
  if (!name) return { error: "Dê um nome ao presente." };
  const totalLimit = Number(formData.get("totalLimit"));
  const maxPerGuest = Number(formData.get("maxPerGuest"));
  const invalid = validateGiftLimits(totalLimit, maxPerGuest);
  if (invalid) return { error: invalid };
  const price = parsePriceToCents(String(formData.get("price") ?? ""));
  if (price === "invalid") return { error: "Preço inválido. Use algo como 250 ou 99,90." };

  const description = String(formData.get("description") ?? "").trim() || null;
  const storeUrl = String(formData.get("storeUrl") ?? "").trim() || null;
  const imageUrl = String(formData.get("imageUrl") ?? "").trim() || null;
  const categoryId = String(formData.get("categoryId") ?? "") || null;
  const isActive = formData.get("isActive") === "on";

  const row: Database["public"]["Tables"]["gifts"]["Insert"] = {
    name, description, store_url: storeUrl, image_url: imageUrl,
    category_id: categoryId, price_cents: price,
    total_limit: totalLimit, max_per_guest: maxPerGuest, is_active: isActive,
  };
  const supabase = createAdminClient();
  const { error } = id
    ? await supabase.from("gifts").update(row).eq("id", id)
    : await supabase.from("gifts").insert(row);
  if (error) return { error: "Não deu certo salvar. Tente de novo." };
  redirect("/admin/presentes");
}

export async function deleteGift(formData: FormData): Promise<void> {
  await requireAdmin();
  const id = String(formData.get("id") ?? "");
  if (id) await createAdminClient().from("gifts").delete().eq("id", id);
  redirect("/admin/presentes");
}

export async function saveCategory(formData: FormData): Promise<void> {
  await requireAdmin();
  const id = String(formData.get("id") ?? "");
  const name = String(formData.get("name") ?? "").trim();
  if (name) {
    const supabase = createAdminClient();
    if (id) {
      await supabase.from("gift_categories").update({ name }).eq("id", id);
    } else {
      const { data } = await supabase
        .from("gift_categories").select("sort_order").order("sort_order", { ascending: false }).limit(1);
      const nextOrder = (data?.[0]?.sort_order ?? -1) + 1;
      await supabase.from("gift_categories").insert({ name, sort_order: nextOrder });
    }
  }
  redirect("/admin/presentes");
}

export async function deleteCategory(formData: FormData): Promise<void> {
  await requireAdmin();
  const id = String(formData.get("id") ?? "");
  if (id) await createAdminClient().from("gift_categories").delete().eq("id", id);
  redirect("/admin/presentes");
}

export async function moveCategory(formData: FormData): Promise<void> {
  await requireAdmin();
  const id = String(formData.get("id") ?? "");
  const direction = String(formData.get("direction") ?? "");
  const supabase = createAdminClient();
  const { data: cats } = await supabase
    .from("gift_categories").select("id, sort_order").order("sort_order").order("name");
  if (cats && id && (direction === "up" || direction === "down")) {
    const index = cats.findIndex((c) => c.id === id);
    const other = direction === "up" ? index - 1 : index + 1;
    if (index >= 0 && other >= 0 && other < cats.length) {
      const a = cats[index];
      const b = cats[other];
      await supabase.from("gift_categories").update({ sort_order: b.sort_order }).eq("id", a.id);
      await supabase.from("gift_categories").update({ sort_order: a.sort_order }).eq("id", b.id);
    }
  }
  redirect("/admin/presentes");
}
