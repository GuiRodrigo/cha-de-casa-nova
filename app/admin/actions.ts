"use server";

import { compare, hash } from "bcryptjs";
import { redirect } from "next/navigation";
import { createAdminSession, destroyAdminSession, isAdminSessionValid } from "@/lib/admin-session";
import { createAdminClient } from "@/lib/supabase/admin";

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
