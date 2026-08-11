"use server";

import { compare, hash } from "bcryptjs";
import { redirect } from "next/navigation";
import { createAdminSession, destroyAdminSession, isAdminSessionValid } from "@/lib/admin-session";
import { disablePreview, enablePreview } from "@/lib/preview";
import { resolveMapsCoords } from "@/lib/maps-resolve";
import { destroySession } from "@/lib/session";
import { createAdminClient } from "@/lib/supabase/admin";
import { parseConvitePayload, parsePriceToCents, validateGiftLimits, validateImageMeta } from "@/lib/admin-validate";
import { buildPixPayload, normalizePixKey } from "@/lib/pix";
import { requireAdmin } from "@/lib/admin-data";
import { generateSlug } from "@/lib/slug";
import { SLOT_COLUMNS, isPhotoSlot } from "@/lib/site-photos";
import { storagePathFromUrl } from "@/lib/storage-path";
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
  let createdGroupId: string | null = null;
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
    let created: { id: string } | null = null;
    for (let attempt = 0; attempt < 5 && !created; attempt++) {
      const { data, error } = await supabase
        .from("guest_groups").insert({ name, slug: generateSlug() }).select("id").single();
      if (error && error.code === "23505") continue;
      if (error || !data) return { error: "Não deu certo salvar. Tente de novo." };
      created = data;
    }
    if (!created) return { error: "Não deu certo salvar. Tente de novo." };
    conviteId = created.id;
    createdGroupId = created.id;
  }

  // Convite criado nesta chamada não pode sobreviver a uma falha nos convidados:
  // ficaria vazio e com slug válido, ou seja, um link público que abre um convite sem ninguém.
  const failSave = async (): Promise<never> => {
    if (createdGroupId) {
      try {
        await supabase.from("guest_groups").delete().eq("id", createdGroupId);
      } catch {
        // rollback best-effort nunca substitui o erro original
      }
    }
    throw new Error("Falha ao salvar convite");
  };

  for (const rid of parsed.removedIds) {
    if (!existingIds.has(rid)) continue;
    const { error } = await supabase.from("guests").delete().eq("id", rid);
    if (error) await failSave();
  }
  for (const g of parsed.guests) {
    if (g.id && parsed.removedIds.includes(g.id)) continue;
    if (g.id) {
      if (!existingIds.has(g.id)) continue;
      const patch: Database["public"]["Tables"]["guests"]["Update"] = {
        name: g.name, group_id: conviteId,
      };
      if (g.resetAnswer) {
        patch.confirmed_at = null;
        patch.declined_at = null;
      }
      const { error } = await supabase.from("guests").update(patch).eq("id", g.id);
      if (error) await failSave();
    } else {
      const { error } = await supabase.from("guests").insert({ name: g.name, group_id: conviteId });
      if (error) await failSave();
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
  const maxPerGroup = Number(formData.get("maxPerGroup"));
  const invalid = validateGiftLimits(totalLimit, maxPerGroup);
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
    total_limit: totalLimit, max_per_group: maxPerGroup, is_active: isActive,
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

// slice(0, n) corta por unidade UTF-16, não por caractere visível: um emoji ZWJ
// (família, casais) ou com modificador de tom de pele ocupa várias unidades e
// seria cortado no meio, gravando um símbolo quebrado. Cortamos por grafema.
function primeirosGrafemas(valor: string, quantidade: number): string {
  const segmenter = new Intl.Segmenter("pt-BR", { granularity: "grapheme" });
  return [...segmenter.segment(valor)].slice(0, quantidade).map((s) => s.segment).join("");
}

export async function saveCategory(formData: FormData): Promise<void> {
  await requireAdmin();
  const id = String(formData.get("id") ?? "");
  const name = String(formData.get("name") ?? "").trim();
  if (name) {
    const icon = primeirosGrafemas(String(formData.get("icon") ?? "").trim(), 2) || null;
    const supabase = createAdminClient();
    if (id) {
      await supabase.from("gift_categories").update({ name, icon }).eq("id", id);
    } else {
      const { data } = await supabase
        .from("gift_categories").select("sort_order").order("sort_order", { ascending: false }).limit(1);
      const nextOrder = (data?.[0]?.sort_order ?? -1) + 1;
      await supabase.from("gift_categories").insert({ name, icon, sort_order: nextOrder });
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

async function deleteStorageImageIfOurs(url: string): Promise<void> {
  const path = storagePathFromUrl(url);
  if (!path) return;
  try {
    await createAdminClient().storage.from("images").remove([path]);
  } catch {
    // best-effort deletion must never fail the save
  }
}

export type SettingsState = { error: string | null; ok: boolean; warning?: string };

export async function saveEventSettings(_prev: SettingsState, formData: FormData): Promise<SettingsState> {
  await requireAdmin();
  const val = (key: string) => String(formData.get(key) ?? "").trim() || null;
  const mapsUrl = val("mapsUrl");
  const supabase = createAdminClient();
  const { data: atual } = await supabase
    .from("settings")
    .select("maps_url, maps_lat, maps_lng")
    .eq("id", 1)
    .maybeSingle();
  const antigas =
    atual?.maps_lat != null && atual.maps_lng != null ? { lat: atual.maps_lat, lng: atual.maps_lng } : null;
  const linkMudou = mapsUrl !== (atual?.maps_url ?? null);
  // Resolver segue o link curto do Maps e pode levar segundos. Só vale a pena
  // quando o link mudou — ou quando ele é o mesmo mas não há coordenada
  // guardada (a tentativa anterior falhou), única forma de o admin recuperar o
  // pin sem trocar o link. Salvar só o horário com o pin já resolvido é grátis.
  const precisaResolver = mapsUrl !== null && (linkMudou || antigas === null);
  const resolvidas = precisaResolver && mapsUrl ? await resolveMapsCoords(mapsUrl) : null;
  // Link igual ao que já estava e a resolução falhou (Google lento ou fora do ar):
  // manter a coordenada boa — salvar o horário não pode apagar o pin do mapa.
  // Link novo ou apagado zera mesmo, para a coordenada nunca contradizer o link.
  const coords = resolvidas ?? (mapsUrl && !linkMudou ? antigas : null);
  const { error } = await supabase
    .from("settings")
    .update({
      event_date: val("eventDate"),
      event_time: val("eventTime"),
      address: val("address"),
      maps_url: mapsUrl,
      maps_lat: coords?.lat ?? null,
      maps_lng: coords?.lng ?? null,
      rsvp_deadline: val("rsvpDeadline"),
    })
    .eq("id", 1);
  if (error) return { error: "Não deu certo salvar. Tente de novo.", ok: false };
  if (mapsUrl && !coords) {
    return {
      error: null,
      ok: true,
      warning: "Salvamos o link, mas não localizamos o ponto no mapa. O site vai mostrar o endereço.",
    };
  }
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
    gift_gate_message: val("giftGateMessage"),
    pix_message: val("pixMessage"),
  };
  const { error } = await supabase.from("settings").update({ site_texts: merged }).eq("id", 1);
  if (error) return { error: "Não deu certo salvar. Tente de novo.", ok: false };
  return { error: null, ok: true };
}

export async function saveSitePhoto(_prev: SettingsState, formData: FormData): Promise<SettingsState> {
  await requireAdmin();
  const field = String(formData.get("field") ?? "");
  const url = String(formData.get("url") ?? "").trim() || null;
  if (field !== "hero_image_url" && field !== "home_image_url" && field !== "favicon_url") {
    return { error: "Campo inválido.", ok: false };
  }
  const supabase = createAdminClient();
  const { data: cur } = await supabase
    .from("settings")
    .select("hero_image_url, home_image_url, favicon_url")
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

/**
 * Grava as duas colunas do slot num único update — é isso que garante que
 * nenhum slot fica com recorte novo apontando para o original antigo.
 * `sourceUrl` ausente significa "só o recorte mudou" (caminho do Reenquadrar).
 */
export async function saveSitePhotoVariant(
  _prev: SettingsState,
  formData: FormData
): Promise<SettingsState> {
  await requireAdmin();
  const slot = String(formData.get("slot") ?? "");
  if (!isPhotoSlot(slot)) return { error: "Campo inválido.", ok: false };
  const cols = SLOT_COLUMNS[slot];

  const url = String(formData.get("url") ?? "").trim() || null;
  const rawSource = formData.get("sourceUrl");
  const sourceUrl = rawSource === null ? undefined : String(rawSource).trim() || null;

  const supabase = createAdminClient();
  const { data: cur } = (await supabase
    .from("settings")
    .select(`${cols.url}, ${cols.source}`)
    .eq("id", 1)
    .maybeSingle()) as { data: Record<string, string | null> | null };
  const previousUrl = (cur?.[cols.url] as string | null) ?? null;
  const previousSource = (cur?.[cols.source] as string | null) ?? null;

  const patch: Record<string, string | null> = { [cols.url]: url };
  if (sourceUrl !== undefined) patch[cols.source] = sourceUrl;

  const { error } = await supabase
    .from("settings")
    .update(patch as Database["public"]["Tables"]["settings"]["Update"])
    .eq("id", 1);
  if (error) return { error: "Não deu certo salvar. Tente de novo.", ok: false };

  // A limpeza compara cada coluna com o valor novo das DUAS colunas do slot.
  // Sem isso, um slot que tenha url e source apontando para o mesmo objeto
  // (chamada legal, nada rejeita) perderia o original na gravação seguinte.
  const nextSource = sourceUrl === undefined ? previousSource : sourceUrl;
  if (previousUrl && previousUrl !== url && previousUrl !== nextSource) {
    await deleteStorageImageIfOurs(previousUrl);
  }
  if (sourceUrl !== undefined && previousSource && previousSource !== sourceUrl && previousSource !== url) {
    await deleteStorageImageIfOurs(previousSource);
  }
  return { error: null, ok: true };
}

/**
 * Copia o original de outro slot para uso neste. Cópia de arquivo, não de URL:
 * cada coluna precisa ser dona exclusiva do seu objeto no Storage para que a
 * limpeza do arquivo antigo nunca derrube a foto do slot vizinho.
 */
export async function copySitePhotoSource(
  _prev: UploadState,
  formData: FormData
): Promise<UploadState> {
  await requireAdmin();
  const from = String(formData.get("from") ?? "");
  if (!isPhotoSlot(from)) return { error: "Campo inválido.", url: null };

  const supabase = createAdminClient();
  const { data, error: readError } = (await supabase
    .from("settings")
    .select(SLOT_COLUMNS[from].source)
    .eq("id", 1)
    .maybeSingle()) as { data: Record<string, string | null> | null; error: unknown };
  if (readError) return { error: "Não deu para ler as fotos salvas. Tente de novo.", url: null };
  const source = (data?.[SLOT_COLUMNS[from].source] as string | null) ?? null;
  if (!source) return { error: "O outro espaço ainda não tem foto para copiar.", url: null };

  const fromPath = storagePathFromUrl(source);
  if (!fromPath) return { error: "Essa foto não pode ser copiada.", url: null };

  // Derivar do último segmento: `split(".").pop()` num caminho sem ponto
  // devolve o caminho inteiro, e o destino viraria uma subpasta acidental.
  const name = fromPath.split("/").pop() ?? "";
  const ext = name.includes(".") ? name.split(".").pop()! : "webp";
  const toPath = `uploads/${crypto.randomUUID()}.${ext}`;
  const { error } = await supabase.storage.from("images").copy(fromPath, toPath);
  if (error) return { error: "Não deu para copiar a foto. Tente de novo.", url: null };

  const { data: pub } = supabase.storage.from("images").getPublicUrl(toPath);
  return { error: null, url: pub.publicUrl };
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

export async function startGuestPreview(): Promise<void> {
  await requireAdmin();
  await destroySession(); // preview nunca mascarado por sessão real de convidado do admin
  await enablePreview();
  redirect("/");
}

export async function stopGuestPreview(): Promise<void> {
  await requireAdmin();
  await disablePreview();
  redirect("/admin/resumo");
}

const TIPOS_DE_CHAVE = ["cpf", "cnpj", "celular", "email", "aleatoria"];

export async function savePixSettings(_prev: SettingsState, formData: FormData): Promise<SettingsState> {
  await requireAdmin();
  const val = (key: string) => String(formData.get(key) ?? "").trim();
  const pixKey = val("pixKey");
  const pixKeyType = val("pixKeyType");
  const ownerName = val("pixOwnerName");
  const city = val("pixCity");

  if (pixKey && (!ownerName || !city)) {
    return {
      error: "Para gerar o QR Code, preencha também o nome do recebedor e a cidade.",
      ok: false,
    };
  }
  if (pixKeyType && !TIPOS_DE_CHAVE.includes(pixKeyType)) {
    return { error: "Tipo de chave inválido.", ok: false };
  }

  // Gravamos a chave já normalizada: o convidado copia a forma que os bancos
  // aceitam, não a que o admin digitou com máscara.
  let chave = pixKey;
  if (pixKey) {
    // Sem o tipo não dá para conferir o formato: uma chave com máscara passaria
    // batido e viraria um QR que o banco do convidado recusa.
    if (!pixKeyType) {
      return { error: "Escolha o tipo da chave para conferirmos o formato.", ok: false };
    }
    const normalizada = normalizePixKey(pixKey, pixKeyType);
    if (!normalizada.ok) return { error: normalizada.error, ok: false };
    chave = normalizada.key;
    // Nome e cidade não vazios ainda não garantem QR: `sanitizePixText` derruba
    // acento e pontuação e pode sobrar string vazia — aí o QR sumiria calado.
    if (!buildPixPayload({ key: chave, name: ownerName, city })) {
      return {
        error:
          "O nome do recebedor e a cidade precisam ter letras ou números — o padrão do QR Code não aceita só símbolos.",
        ok: false,
      };
    }
  }

  const { error } = await createAdminClient()
    .from("settings")
    .update({
      pix_key: chave || null,
      pix_key_type: chave ? pixKeyType || null : null,
      pix_owner_name: chave ? ownerName : null,
      pix_city: chave ? city : null,
    })
    .eq("id", 1);
  if (error) return { error: "Não deu certo salvar. Tente de novo.", ok: false };
  return { error: null, ok: true };
}
