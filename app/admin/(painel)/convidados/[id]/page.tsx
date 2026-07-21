import Link from "next/link";
import { notFound } from "next/navigation";
import { GuestForm } from "@/components/admin/guest-form";
import { getGroups, getGuest, requireAdmin } from "@/lib/admin-data";
import { createAdminClient } from "@/lib/supabase/admin";

export default async function EditarConvidadoPage({ params }: { params: Promise<{ id: string }> }) {
  await requireAdmin();
  const { id } = await params;
  const guest = await getGuest(id);
  if (!guest) notFound();
  const groups = await getGroups();
  const { data: samePhone } = await createAdminClient()
    .from("guests").select("name").eq("phone", guest.phone).neq("id", guest.id).limit(1);
  return (
    <main className="shell flex flex-col gap-4 px-5 py-6">
      <Link href="/admin/convidados" className="btn-back">← Voltar</Link>
      <h1 className="font-display text-xl font-semibold text-ink">{guest.name}</h1>
      <GuestForm
        guest={{
          id: guest.id,
          name: guest.name,
          phone: guest.phone,
          groupId: guest.group_id,
          answered: Boolean(guest.confirmed_at || guest.declined_at),
          duplicatePhoneOf: samePhone?.[0]?.name ?? null,
        }}
        groups={groups}
      />
    </main>
  );
}
