import Link from "next/link";
import { GiftForm } from "@/components/admin/gift-form";
import { getCategories, requireAdmin } from "@/lib/admin-data";

export default async function NovoPresentePage() {
  await requireAdmin();
  const categories = await getCategories();
  return (
    <main className="shell flex flex-col gap-4 px-5 py-6">
      <Link href="/admin/presentes" className="btn-back">← Voltar</Link>
      <h1 className="font-display text-xl font-semibold text-ink">Novo presente</h1>
      <GiftForm
        gift={{
          id: null, name: "", description: "", priceReais: "", storeUrl: "",
          categoryId: null, totalLimit: 1, maxPerGuest: 1, isActive: true, imageUrl: null, taken: 0,
        }}
        categories={categories.map((c) => ({ id: c.id, name: c.name }))}
      />
    </main>
  );
}
