import Link from "next/link";
import { ConviteForm } from "@/components/admin/convite-form";
import { requireAdmin } from "@/lib/admin-data";

export default async function NovoConvitePage() {
  await requireAdmin();
  return (
    <main className="shell flex flex-col gap-4 px-5 py-6">
      <Link href="/admin/convidados" className="btn-back">← Voltar</Link>
      <h1 className="font-display text-xl font-semibold text-ink">Novo convite</h1>
      <ConviteForm convite={{ id: null, name: "", guests: [] }} />
    </main>
  );
}
