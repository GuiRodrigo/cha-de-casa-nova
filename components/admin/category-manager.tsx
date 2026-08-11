"use client";

import { deleteCategory, moveCategory, saveCategory } from "@/app/admin/actions";
import { ConfirmSubmit } from "./confirm-submit";

export function CategoryManager({ categories }: { categories: { id: string; name: string; icon: string | null }[] }) {
  return (
    <section className="rounded-app border border-line">
      <div className="border-b border-line px-4 py-2.5">
        <span className="label-upper">Categorias</span>
      </div>
      <ul>
        {categories.map((c, i) => (
          <li key={c.id} className="flex items-center justify-between border-b border-line px-4 py-2.5 last:border-0">
            <span className="flex items-center gap-2">
              <span aria-hidden className="text-base">{c.icon ?? "🎁"}</span>
              <span className="text-sm font-bold text-ink">{c.name}</span>
            </span>
            <span className="flex items-center gap-3">
              <form action={moveCategory}>
                <input type="hidden" name="id" value={c.id} />
                <input type="hidden" name="direction" value="up" />
                <button type="submit" disabled={i === 0} className="text-inkmuted disabled:opacity-30" aria-label={`Subir ${c.name}`}>↑</button>
              </form>
              <form action={moveCategory}>
                <input type="hidden" name="id" value={c.id} />
                <input type="hidden" name="direction" value="down" />
                <button type="submit" disabled={i === categories.length - 1} className="text-inkmuted disabled:opacity-30" aria-label={`Descer ${c.name}`}>↓</button>
              </form>
              <form
                action={saveCategory}
                onSubmit={(e) => {
                  const form = e.currentTarget;
                  const name = window.prompt("Novo nome da categoria:", c.name);
                  if (!name) { e.preventDefault(); return; }
                  const icon = window.prompt("Emoji da categoria (deixe vazio para nenhum):", c.icon ?? "");
                  (form.elements.namedItem("name") as HTMLInputElement).value = name;
                  // `null` = cancelou o prompt do ícone: mantém o que já está no
                  // campo (o ícone atual). `""` = limpou de propósito: remove.
                  // Cancelar nunca pode apagar dado.
                  if (icon !== null) {
                    (form.elements.namedItem("icon") as HTMLInputElement).value = icon;
                  }
                }}
              >
                <input type="hidden" name="id" value={c.id} />
                <input type="hidden" name="name" defaultValue={c.name} />
                <input type="hidden" name="icon" defaultValue={c.icon ?? ""} />
                <button type="submit" className="text-xs font-bold text-inkmuted">Renomear</button>
              </form>
              <form action={deleteCategory}>
                <input type="hidden" name="id" value={c.id} />
                <ConfirmSubmit
                  message="Excluir a categoria? Os presentes dela ficam sem categoria."
                  label="Excluir"
                  className="text-xs font-bold text-red-600"
                />
              </form>
            </span>
          </li>
        ))}
      </ul>
      <form
        action={saveCategory}
        className="flex gap-2 border-t border-line p-3"
      >
        <input
          name="icon" placeholder="🎁" aria-label="Emoji da categoria" maxLength={16}
          className="w-14 rounded-app border-[1.5px] border-line px-2 py-2 text-center text-sm outline-none focus:border-brand"
        />
        <input
          name="name" placeholder="Nova categoria…" aria-label="Nome da nova categoria"
          className="flex-1 rounded-app border-[1.5px] border-line px-3 py-2 text-sm outline-none focus:border-brand"
        />
        <button type="submit" className="rounded-app bg-brand px-4 py-2 text-sm font-bold text-white">Criar</button>
      </form>
    </section>
  );
}
