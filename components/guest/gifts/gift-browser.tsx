"use client";

import { useRouter } from "next/navigation";
import { useMemo, useState } from "react";
import { filterGiftSections } from "@/lib/gift-search";
import type { GiftSection } from "@/lib/gift-types";
import { normalizeText } from "@/lib/text";
import { GiftFilters, type CategoryChip } from "./gift-filters";
import { GiftSectionBlock } from "./gift-section";
import { SelectionBar } from "./selection-bar";
import { useGiftSelection } from "./use-gift-selection";

export function GiftBrowser({
  sections,
  isPreview,
  concludeHref,
}: {
  sections: GiftSection[];
  isPreview: boolean;
  concludeHref: string;
}) {
  const router = useRouter();
  const [query, setQuery] = useState("");
  const [categoryId, setCategoryId] = useState<string | null>(null);
  const { quantities, isSaving, toast, apply, selectedCount } = useGiftSelection({
    sections,
    isPreview,
  });

  const categories: CategoryChip[] = useMemo(
    () =>
      sections
        .filter((s): s is GiftSection & { id: string } => Boolean(s.id))
        .map((s) => ({ id: s.id, title: s.title ?? "Presentes", icon: s.icon })),
    [sections]
  );

  const visiveis = useMemo(
    () => filterGiftSections(sections, { query, categoryId }),
    [sections, query, categoryId]
  );
  // Mesma condição que `filterGiftSections` usa para decidir se filtra por nome.
  const buscando = normalizeText(query).length > 0;

  return (
    <div className="flex flex-1 flex-col">
      <GiftFilters
        query={query}
        onQueryChange={setQuery}
        categories={categories}
        activeCategoryId={categoryId}
        onCategoryChange={setCategoryId}
      />

      {visiveis.length === 0 ? (
        <p className="mt-10 px-1 text-center text-sm text-inkmuted">
          Nenhum presente encontrado com esse nome.
        </p>
      ) : (
        visiveis.map((section) => (
          <GiftSectionBlock
            key={section.id ?? "sem-categoria"}
            section={section}
            quantities={quantities}
            isSaving={isSaving}
            forcarAberta={buscando}
            onToggle={(g) => apply(g, (quantities[g.id] ?? 0) > 0 ? 0 : 1)}
            onChangeQuantity={(g, next) => apply(g, next)}
          />
        ))
      )}

      {toast && (
        <div className="pointer-events-none sticky bottom-24 z-20 flex justify-center px-5">
          <div className="rounded-full bg-ink px-4 py-2.5 text-[13px] font-semibold text-white shadow-lg">
            {toast}
          </div>
        </div>
      )}

      <div className="pb-4" />
      <SelectionBar count={selectedCount} onConclude={() => router.push(concludeHref)} />
    </div>
  );
}
