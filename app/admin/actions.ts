"use server";

import { compare, hash } from "bcryptjs";
import { redirect } from "next/navigation";
import { createAdminSession, destroyAdminSession, isAdminSessionValid } from "@/lib/admin-session";
import { createAdminClient } from "@/lib/supabase/admin";
import { parseConvitePayload, parsePriceToCents, validateGiftLimits, validateGuestInput, validateImageMeta } from "@/lib/admin-validate";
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

  if (!groupId) return { error: "Todo convidado precisa de um convite." };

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

export type SaveConviteState = { error: string | null };

export async function saveConvite(_prev: SaveConviteState, formData: FormData): Promise<SaveConviteState> {
  await requireAdmin();
  const id = String(formData.get("id") ?? "");
  const name = String(formData.get("name") ?? "").trim();
  if (!name) return { error: "Dê um nome ao convite." };
  const parsed = parseConvitePayload(
    String(formData.get("payload") ?? ""),
    String(formData.get("removedIds") ?? "[]")
  );
  if (!parsed.ok) return { error: parsed.error };

  const supabase = createAdminClient();
  const willInsert = parsed.guests.filter((g) => !g.id).length;

  let conviteId = id;
  let existingIds = new Set<string>();
  if (conviteId) {
    const { data: existing } = await supabase.from("guests").select("id").eq("group_id", conviteId);
    existingIds = new Set((existing ?? []).map((g) => g.id));
    const willKeep = parsed.guests.filter(
      (g) => g.id && existingIds.has(g.id) && !parsed.removedIds.includes(g.id)
    ).length;
    if (willKeep + willInsert === 0) {
      return { error: "O convite precisa de pelo menos um convidado." };
    }
    const { error } = await supabase.from("guest_groups").update({ name }).eq("id", conviteId);
    if (error) return { error: "Não deu certo salvar. Tente de novo." };
  } else {
    if (willInsert === 0) {
      return { error: "O convite precisa de pelo menos um convidado." };
    }
    const { data, error } = await supabase.from("guest_groups").insert({ name }).select("id").single();
    if (error || !data) return { error: "Não deu certo salvar. Tente de novo." };
    conviteId = data.id;
  }

  for (const rid of parsed.removedIds) {
    if (!existingIds.has(rid)) continue;
    const { error } = await supabase.from("guests").delete().eq("id", rid);
    if (error) throw new Error("Falha ao salvar convite");
  }
  for (const g of parsed.guests) {
    if (g.id && parsed.removedIds.includes(g.id)) continue;
    if (g.id) {
      if (!existingIds.has(g.id)) continue;
      const patch: Database["public"]["Tables"]["guests"]["Update"] = {
        name: g.name, phone: g.phone, group_id: conviteId,
      };
      if (g.resetAnswer) {
        patch.confirmed_at = null;
        patch.declined_at = null;
      }
      const { error } = await supabase.from("guests").update(patch).eq("id", g.id);
      if (error) throw new Error("Falha ao salvar convite");
    } else {
      const { error } = await supabase.from("guests").insert({ name: g.name, phone: g.phone, group_id: conviteId });
      if (error) throw new Error("Falha ao salvar convite");
    }
  }
  redirect("/admin/convidados");
}

export async function deleteConvite(formData: FormData): Promise<void> {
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

export type UploadState = { error: string | null; url: string | null };

const EXT_BY_TYPE: Record<string, string> = {
  "image/jpeg": "jpg",
  "image/png": "png",
  "image/webp": "webp",
};

export async function uploadImage(_prev: UploadState, formData: FormData): Promise<UploadState> {
  await requireAdmin();
  const file = formData.get("file");
  if (!(file instanceof File) || file.size === 0) return { error: "Escolha um arquivo.", url: null };
  const invalid = validateImageMeta(file.type, file.size);
  if (invalid) return { error: invalid, url: null };
  const supabase = createAdminClient();
  const path = `uploads/${crypto.randomUUID()}.${EXT_BY_TYPE[file.type]}`;
  const bytes = Buffer.from(await file.arrayBuffer());
  const { error } = await supabase.storage.from("images").upload(path, bytes, { contentType: file.type });
  if (error) return { error: "Falha no envio. Tente de novo.", url: null };
  const { data } = supabase.storage.from("images").getPublicUrl(path);
  return { error: null, url: data.publicUrl };
}

const BUCKET_URL_MARKER = "/storage/v1/object/public/images/";

async function deleteStorageImageIfOurs(url: string): Promise<void> {
  const index = url.indexOf(BUCKET_URL_MARKER);
  if (index === -1) return;
  const path = url.slice(index + BUCKET_URL_MARKER.length);
  if (!path) return;
  try {
    await createAdminClient().storage.from("images").remove([decodeURIComponent(path)]);
  } catch {
    // best-effort deletion must never fail the save
  }
}

export type SettingsState = { error: string | null; ok: boolean };

export async function saveEventSettings(_prev: SettingsState, formData: FormData): Promise<SettingsState> {
  await requireAdmin();
  const val = (key: string) => String(formData.get(key) ?? "").trim() || null;
  const { error } = await createAdminClient()
    .from("settings")
    .update({
      event_date: val("eventDate"),
      event_time: val("eventTime"),
      address: val("address"),
      maps_url: val("mapsUrl"),
      rsvp_deadline: val("rsvpDeadline"),
    })
    .eq("id", 1);
  if (error) return { error: "Não deu certo salvar. Tente de novo.", ok: false };
  return { error: null, ok: true };
}

export async function saveSiteTexts(_prev: SettingsState, formData: FormData): Promise<SettingsState> {
  await requireAdmin();
  const supabase = createAdminClient();
  const { data } = await supabase.from("settings").select("site_texts").eq("id", 1).maybeSingle();
  const current = (data?.site_texts ?? {}) as Record<string, unknown>;
  const val = (key: string) => String(formData.get(key) ?? "").trim();
  const merged = {
    ...current,
    couple_names: val("coupleNames"),
    welcome_text: val("welcomeText"),
    message: val("message"),
  };
  const { error } = await supabase.from("settings").update({ site_texts: merged }).eq("id", 1);
  if (error) return { error: "Não deu certo salvar. Tente de novo.", ok: false };
  return { error: null, ok: true };
}

export async function saveSitePhoto(_prev: SettingsState, formData: FormData): Promise<SettingsState> {
  await requireAdmin();
  const field = String(formData.get("field") ?? "");
  const url = String(formData.get("url") ?? "").trim() || null;
  if (field !== "hero_image_url" && field !== "home_image_url") {
    return { error: "Campo inválido.", ok: false };
  }
  const supabase = createAdminClient();
  const { data: cur } = await supabase
    .from("settings")
    .select("hero_image_url, home_image_url")
    .eq("id", 1)
    .maybeSingle();
  const previous = cur?.[field] ?? null;
  const patch: Database["public"]["Tables"]["settings"]["Update"] = { [field]: url };
  const { error } = await supabase
    .from("settings")
    .update(patch)
    .eq("id", 1);
  if (error) return { error: "Não deu certo salvar. Tente de novo.", ok: false };
  if (previous && previous !== url) await deleteStorageImageIfOurs(previous);
  return { error: null, ok: true };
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
