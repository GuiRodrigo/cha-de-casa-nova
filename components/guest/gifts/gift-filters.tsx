"use client";

export type CategoryChip = { id: string; title: string; icon: string | null };

export function GiftFilters({
  query,
  onQueryChange,
  categories,
  activeCategoryId,
  onCategoryChange,
}: {
  query: string;
  onQueryChange: (value: string) => void;
  categories: CategoryChip[];
  activeCategoryId: string | null;
  onCategoryChange: (id: string | null) => void;
}) {
  return (
    <div className="mt-4">
      <div className="flex items-center gap-2 rounded-[12px] border-[1.5px] border-line bg-white px-3 py-2.5 focus-within:border-brand">
        <span aria-hidden className="text-inkmuted">🔍</span>
        <input
          type="search"
          value={query}
          onChange={(e) => onQueryChange(e.target.value)}
          placeholder="Buscar presente"
          aria-label="Buscar presente pelo nome"
          className="w-full bg-transparent text-[13.5px] text-ink outline-none placeholder:text-inkmuted/70"
        />
      </div>
      {categories.length > 0 && (
        <div className="-mx-5 mt-2.5 flex gap-1.5 overflow-x-auto px-5 pb-1 [scrollbar-width:none] [&::-webkit-scrollbar]:hidden">
          {[{ id: "", title: "Todos", icon: null }, ...categories].map((c) => {
            const id = c.id === "" ? null : c.id;
            const ativo = activeCategoryId === id;
            return (
              <button
                key={c.id || "todos"}
                type="button"
                aria-pressed={ativo}
                onClick={() => onCategoryChange(id)}
                className={`shrink-0 whitespace-nowrap rounded-full border-[1.5px] px-3 py-1.5 font-label text-[11px] font-extrabold transition-colors ${
                  ativo ? "border-brand bg-brand text-white" : "border-line bg-white text-inkmuted"
                }`}
              >
                {c.icon ? `${c.icon} ` : ""}
                {c.title}
              </button>
            );
          })}
        </div>
      )}
    </div>
  );
}
