"use client";

import type { GiftView } from "@/lib/gift-types";

function Spinner() {
  return (
    <span
      aria-hidden
      className="h-[15px] w-[15px] animate-spin rounded-full border-2 border-brandsoft border-t-brand"
    />
  );
}

export function GiftTile({
  gift,
  quantity,
  saving,
  onToggle,
  onChangeQuantity,
}: {
  gift: GiftView;
  quantity: number;
  saving: boolean;
  onToggle: () => void;
  onChangeQuantity: (next: number) => void;
}) {
  const escolhido = quantity > 0;
  const comContador = escolhido && gift.maxSelectable > 1;

  return (
    <div
      className={`flex h-[88px] flex-col justify-between rounded-[14px] border-2 p-2 transition-colors ${
        escolhido ? "border-brand bg-softbg/60" : "border-line bg-white"
      }`}
    >
      <span
        className={`flex flex-1 items-center text-[13px] leading-[1.22] ${
          escolhido ? "font-extrabold text-brand" : "font-semibold text-ink"
        }`}
      >
        <span className="line-clamp-2">{gift.name}</span>
      </span>

      {comContador ? (
        <span
          aria-busy={saving}
          className="flex h-[30px] items-center justify-between rounded-[9px] border-[1.5px] border-brand px-[3px]"
        >
          <button
            type="button"
            aria-label={`Diminuir quantidade de ${gift.name}`}
            disabled={saving}
            onClick={() => onChangeQuantity(quantity - 1)}
            className="flex h-6 w-[26px] items-center justify-center rounded-[7px] bg-softbg text-[15px] font-extrabold text-ink disabled:opacity-40"
          >
            −
          </button>
          <b className="text-[13px] font-extrabold text-brand">{saving ? <Spinner /> : quantity}</b>
          <button
            type="button"
            aria-label={`Aumentar quantidade de ${gift.name}`}
            disabled={saving || quantity >= gift.maxSelectable}
            onClick={() => onChangeQuantity(quantity + 1)}
            className="flex h-6 w-[26px] items-center justify-center rounded-[7px] bg-softbg text-[15px] font-extrabold text-ink disabled:opacity-40"
          >
            +
          </button>
        </span>
      ) : (
        <button
          type="button"
          aria-label={escolhido ? `Remover ${gift.name}` : `Escolher ${gift.name}`}
          aria-busy={saving}
          disabled={saving}
          onClick={onToggle}
          className={`flex h-[30px] items-center justify-center gap-1.5 rounded-[9px] font-label text-[11px] font-extrabold transition-colors ${
            escolhido
              ? "bg-brand text-white"
              : "border-[1.5px] border-line bg-white text-brand"
          }`}
        >
          {saving ? <Spinner /> : escolhido ? "✓ Escolhido" : "Escolher"}
        </button>
      )}
    </div>
  );
}
