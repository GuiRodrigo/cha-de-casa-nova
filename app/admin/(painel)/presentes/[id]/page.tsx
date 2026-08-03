import Link from "next/link";
import { notFound } from "next/navigation";
import { GiftForm } from "@/components/admin/gift-form";
import { getCategories, getGift, requireAdmin } from "@/lib/admin-data";
import { createAdminClient } from "@/lib/supabase/admin";

export default async function EditarPresentePage({ params }: { params: Promise<{ id: string }> }) {
  await requireAdmin();
  const { id } = await params;
  const gift = await getGift(id);
  if (!gift) notFound();
  const categories = await getCategories();
  const { data: selections } = await createAdminClient()
    .from("gift_selections").select("quantity").eq("gift_id", gift.id);
  const taken = (selections ?? []).reduce((sum, s) => sum + s.quantity, 0);
  return (
    <main className="shell flex flex-col gap-4 px-5 py-6">
      <Link href="/admin/presentes" className="btn-back">← Voltar</Link>
      <h1 className="font-display text-xl font-semibold text-ink">{gift.name}</h1>
      <GiftForm
        gift={{
          id: gift.id,
          name: gift.name,
          description: gift.description ?? "",
          priceReais: gift.price_cents != null ? String(gift.price_cents / 100).replace(".", ",") : "",
          storeUrl: gift.store_url ?? "",
          categoryId: gift.category_id,
          totalLimit: gift.total_limit,
          maxPerGroup: gift.max_per_group,
          isActive: gift.is_active,
          imageUrl: gift.image_url,
          taken,
        }}
        categories={categories.map((c) => ({ id: c.id, name: c.name }))}
      />
    </main>
  );
}
