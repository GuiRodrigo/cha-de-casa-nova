import Link from "next/link";
import { notFound } from "next/navigation";
import { ConviteForm } from "@/components/admin/convite-form";
import { getAllGuestPhones, getConvite, requireAdmin } from "@/lib/admin-data";

export default async function EditarConvitePage({ params }: { params: Promise<{ id: string }> }) {
  await requireAdmin();
  const { id } = await params;
  const convite = await getConvite(id);
  if (!convite) notFound();
  const allPhones = await getAllGuestPhones();
  return (
    <main className="shell flex flex-col gap-4 px-5 py-6">
      <Link href="/admin/convidados" className="btn-back">← Voltar</Link>
      <h1 className="font-display text-xl font-semibold text-ink">{convite.name}</h1>
      <ConviteForm
        convite={{
          id: convite.id,
          name: convite.name,
          guests: convite.guests.map((g) => ({
            id: g.id, name: g.name, phone: g.phone,
            answered: Boolean(g.confirmed_at || g.declined_at),
          })),
        }}
        allPhones={allPhones}
      />
    </main>
  );
}
