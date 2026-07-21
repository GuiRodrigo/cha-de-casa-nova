import Link from "next/link";
import { GuestList, type GroupEntry } from "@/components/admin/guest-list";
import { getGuestsGrouped, requireAdmin } from "@/lib/admin-data";

export default async function ConvidadosPage() {
  await requireAdmin();
  const { groups } = await getGuestsGrouped();
  const entries: GroupEntry[] = groups.map((g) => ({
    id: g.id,
    name: g.name,
    guests: g.guests.map((gu) => ({
      id: gu.id,
      name: gu.name,
      phone: gu.phone,
      state: gu.confirmed_at ? "confirmed" : gu.declined_at ? "declined" : "pending",
    })),
  }));
  return (
    <main className="shell flex flex-col gap-4 px-5 py-6">
      <div className="flex items-center justify-between">
        <h1 className="font-display text-xl font-semibold text-ink">Convidados</h1>
        <Link href="/admin/convidados/novo" className="rounded-app bg-brand px-4 py-2 text-sm font-bold text-white">
          + Novo
        </Link>
      </div>
      {entries.length === 0 ? (
        <p className="text-sm text-inkmuted">Nenhum convidado ainda. Toque em “+ Novo” para começar a lista.</p>
      ) : (
        <GuestList groups={entries} />
      )}
    </main>
  );
}
