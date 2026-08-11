import Link from "next/link";
import { CategoryManager } from "@/components/admin/category-manager";
import { getCategories, getGiftsAdmin, requireAdmin } from "@/lib/admin-data";

export default async function PresentesPage() {
  await requireAdmin();
  const [{ sections }, categories] = await Promise.all([getGiftsAdmin(), getCategories()]);
  return (
    <main className="shell flex flex-col gap-4 px-5 py-6">
      <div className="flex items-center justify-between">
        <h1 className="font-display text-xl font-semibold text-ink">Presentes</h1>
        <Link href="/admin/presentes/novo" className="rounded-app bg-brand px-4 py-2 text-sm font-bold text-white">
          + Novo
        </Link>
      </div>
      {sections.length === 0 && (
        <p className="text-sm text-inkmuted">Nenhum presente ainda. Toque em “+ Novo” para começar a lista.</p>
      )}
      {sections.map((section) => (
        <section key={section.title ?? "all"}>
          {section.title && <h2 className="label-upper pb-2">{section.title}</h2>}
          <ul className="flex flex-col gap-2">
            {section.gifts.map((g) => (
              <li key={g.id}>
                <Link href={`/admin/presentes/${g.id}`} className="flex items-center gap-3 rounded-app border border-line p-3">
                  <span className="h-12 w-12 shrink-0 overflow-hidden rounded-lg bg-softbg">
                    {g.image_url && (
                      // eslint-disable-next-line @next/next/no-img-element
                      <img src={g.image_url} alt="" className="h-full w-full object-cover" />
                    )}
                  </span>
                  <span className="flex-1">
                    <span className="block text-sm font-bold text-ink">{g.name}</span>
                    <span className={`block text-[12.5px] ${g.taken > g.total_limit ? "text-red-600" : "text-inkmuted"}`}>
                      {g.taken} de {g.total_limit} escolhidos
                    </span>
                  </span>
                  {!g.is_active && (
                    <span className="font-label text-[10px] font-bold uppercase tracking-[0.08em] text-inkmuted">Inativo</span>
                  )}
                </Link>
              </li>
            ))}
          </ul>
        </section>
      ))}
      <CategoryManager categories={categories.map((c) => ({ id: c.id, name: c.name, icon: c.icon }))} />
    </main>
  );
}
