"use client";

import { useState } from "react";
import type { GiftSection, GiftView } from "@/lib/gift-types";
import { GiftTile } from "./gift-tile";

export function GiftSectionBlock({
  section,
  quantities,
  isSaving,
  onToggle,
  onChangeQuantity,
}: {
  section: GiftSection;
  quantities: Record<string, number>;
  isSaving: (giftId: string) => boolean;
  onToggle: (gift: GiftView) => void;
  onChangeQuantity: (gift: GiftView, next: number) => void;
}) {
  const [aberta, setAberta] = useState(true);
  const escolhidos = section.gifts.filter((g) => (quantities[g.id] ?? 0) > 0).length;

  return (
    <section className="mt-4">
      <button
        type="button"
        aria-expanded={aberta}
        onClick={() => setAberta((v) => !v)}
        className="flex w-full items-center gap-2.5 px-1 pb-2.5"
      >
        <span className="flex h-[26px] w-[26px] shrink-0 items-center justify-center rounded-[9px] bg-softbg text-[14px]">
          {section.icon ?? "🎁"}
        </span>
        <span className="label-upper !text-ink">{section.title ?? "Presentes"}</span>
        <span className="ml-auto rounded-full bg-softbg px-2 py-0.5 font-label text-[10px] font-extrabold text-brand">
          {escolhidos > 0 ? `${escolhidos}/${section.gifts.length}` : section.gifts.length}
        </span>
        <span aria-hidden className="text-inkmuted">{aberta ? "▾" : "▸"}</span>
      </button>
      {aberta && (
        <div className="grid grid-cols-2 gap-2">
          {section.gifts.map((g) => (
            <GiftTile
              key={g.id}
              gift={g}
              quantity={quantities[g.id] ?? 0}
              saving={isSaving(g.id)}
              onToggle={() => onToggle(g)}
              onChangeQuantity={(next) => onChangeQuantity(g, next)}
            />
          ))}
        </div>
      )}
    </section>
  );
}
