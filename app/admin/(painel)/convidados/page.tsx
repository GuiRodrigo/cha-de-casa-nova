import Link from "next/link";
import { ConviteList, type ConviteEntry } from "@/components/admin/convite-list";
import { getConvites, requireAdmin } from "@/lib/admin-data";

export default async function ConvidadosPage() {
  await requireAdmin();
  const convites = await getConvites();
  const entries: ConviteEntry[] = convites.map((c) => ({
    id: c.id,
    name: c.name,
    guests: c.guests.map((g) => ({
      id: g.id,
      name: g.name,
      phone: g.phone,
      state: g.confirmed_at ? "confirmed" : g.declined_at ? "declined" : "pending",
    })),
  }));
  return (
    <main className="shell flex flex-col gap-4 px-5 py-6">
      <div className="flex items-center justify-between">
        <h1 className="font-display text-xl font-semibold text-ink">Convites</h1>
        <Link href="/admin/convidados/novo" className="rounded-app bg-brand px-4 py-2 text-sm font-bold text-white">
          + Novo convite
        </Link>
      </div>
      {entries.length === 0 ? (
        <p className="text-sm text-inkmuted">Nenhum convite ainda. Toque em “+ Novo convite” para montar a lista.</p>
      ) : (
        <ConviteList convites={entries} />
      )}
    </main>
  );
}
