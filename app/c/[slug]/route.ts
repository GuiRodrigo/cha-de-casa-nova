import { redirect } from "next/navigation";
import { isValidSlug } from "@/lib/slug";
import { createInviteSession } from "@/lib/session";
import { createAdminClient } from "@/lib/supabase/admin";

export async function GET(_req: Request, ctx: { params: Promise<{ slug: string }> }) {
  const { slug } = await ctx.params;
  if (isValidSlug(slug)) {
    const { data } = await createAdminClient()
      .from("guest_groups").select("id").eq("slug", slug).maybeSingle();
    if (data) {
      await createInviteSession(data.id);
      redirect("/convite");
    }
  }
  redirect("/convite-nao-encontrado");
}
