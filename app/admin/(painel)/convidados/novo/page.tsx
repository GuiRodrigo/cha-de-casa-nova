import Link from "next/link";
import { GuestForm } from "@/components/admin/guest-form";
import { getGroups, requireAdmin } from "@/lib/admin-data";

export default async function NovoConvidadoPage() {
  await requireAdmin();
  const groups = await getGroups();
  return (
    <main className="shell flex flex-col gap-4 px-5 py-6">
      <Link href="/admin/convidados" className="btn-back">← Voltar</Link>
      <h1 className="font-display text-xl font-semibold text-ink">Novo convidado</h1>
      <GuestForm
        guest={{ id: null, name: "", phone: "", groupId: null, answered: false, duplicatePhoneOf: null }}
        groups={groups}
      />
    </main>
  );
}
