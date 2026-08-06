"use client";

import { useRouter } from "next/navigation";
import { useEffect, useRef, useState, useTransition } from "react";
import { setGift } from "@/app/actions";
import { formatPrice } from "@/lib/format";
import type { GiftSection, GiftView } from "@/lib/guest-data";
import { FixedCta } from "./fixed-cta";

const TOAST_MESSAGES = {
  sold_out: "Esse presente acabou de esgotar 😢",
  unavailable: "Esse presente não está mais disponível",
  generic: "Não deu certo. Tente de novo.",
} as const;

export function GiftGrid({
  sections,
  showContinue,
}: {
  sections: GiftSection[];
  showContinue: boolean;
}) {
  const router = useRouter();
  const [, startTransition] = useTransition();
  const [view, setView] = useState<"lista" | "cards">("lista");
  const allGifts = sections.flatMap((s) => s.gifts);
  const [qty, setQty] = useState<Record<string, number>>(() =>
    Object.fromEntries(allGifts.map((g) => [g.id, g.myQuantity]))
  );
  const [busyId, setBusyId] = useState<string | null>(null);
  const [toast, setToast] = useState<string | null>(null);
  const toastTimer = useRef<ReturnType<typeof setTimeout> | null>(null);

  useEffect(() => () => { if (toastTimer.current) clearTimeout(toastTimer.current); }, []);

  const showToast = (msg: string) => {
    setToast(msg);
    if (toastTimer.current) clearTimeout(toastTimer.current);
    toastTimer.current = setTimeout(() => setToast(null), 3000);
  };

  const apply = (gift: GiftView, next: number) => {
    if (busyId !== null) return;
    setBusyId(gift.id);
    const prev = qty[gift.id] ?? 0;
    setQty((q) => ({ ...q, [gift.id]: next }));
    startTransition(async () => {
      try {
        const res = await setGift(gift.id, next);
        if (!res.ok) {
          setQty((q) => ({ ...q, [gift.id]: prev }));
          showToast(TOAST_MESSAGES[res.error]);
        }
        router.refresh();
      } catch {
        setQty((q) => ({ ...q, [gift.id]: prev }));
        showToast(TOAST_MESSAGES.generic);
      } finally {
        setBusyId(null);
      }
    });
  };

  const count = Object.values(qty).filter((n) => n > 0).length;

  return (
    <div className="flex flex-1 flex-col">
      <div className="mt-5 flex items-center justify-end gap-1 rounded-full border-[1.5px] border-line bg-white p-1 self-end">
        {(["lista", "cards"] as const).map((v) => (
          <button
            key={v}
            type="button"
            aria-pressed={view === v}
            onClick={() => setView(v)}
            className={`rounded-full px-3.5 py-1.5 font-label text-[12px] font-extrabold capitalize transition-colors ${
              view === v ? "bg-brand text-white" : "text-inkmuted"
            }`}
          >
            {v}
          </button>
        ))}
      </div>

      {sections.map((section) => (
        <section key={section.title ?? "all"} className="mt-3">
          {section.title && (
            <h2 className="label-upper px-1 pb-2">{section.title}</h2>
          )}
          {view === "lista" ? (
            <div className="overflow-hidden rounded-[18px] border-[1.5px] border-line bg-white">
              {section.gifts.map((g, i) => {
                const n = qty[g.id] ?? 0;
                const on = n > 0;
                return (
                  <div
                    key={g.id}
                    className={`${i > 0 ? "border-t border-line" : ""} ${on ? "bg-softbg/60" : ""} transition-colors`}
                  >
                    <button
                      type="button"
                      aria-label={on ? `Remover ${g.name}` : `Escolher ${g.name}`}
                      disabled={busyId !== null}
                      onClick={() => apply(g, on ? 0 : 1)}
                      className="flex w-full items-center gap-3 px-4 py-3 text-left"
                    >
                      <span className="min-w-0 flex-1">
                        <span className="block font-label text-[14px] font-bold leading-tight text-ink">
                          {g.name}
                        </span>
                        {g.description && (
                          <span className="mt-0.5 block text-[11.5px] leading-[1.35] text-inkmuted">{g.description}</span>
                        )}
                        {g.priceCents != null && (
                          <span className="mt-0.5 block text-[11.5px] font-bold text-inkmuted">{formatPrice(g.priceCents)}</span>
                        )}
                      </span>
                      <span
                        aria-hidden
                        className={`flex h-[30px] w-[30px] shrink-0 items-center justify-center rounded-full text-[15px] font-extrabold ${
                          on ? "bg-brand text-white" : "border-[1.5px] border-line bg-white text-inkmuted"
                        }`}
                      >
                        {on ? "✓" : "+"}
                      </span>
                    </button>
                    {(g.storeUrl || (on && g.maxSelectable > 1)) && (
                      <div className="-mt-1 flex items-center justify-between gap-3 px-4 pb-3">
                        {g.storeUrl ? (
                          <a
                            href={g.storeUrl} target="_blank" rel="noreferrer"
                            className="text-[11.5px] font-bold text-brand"
                          >
                            Ver na loja ↗
                          </a>
                        ) : <span />}
                        {on && g.maxSelectable > 1 && (
                          <span className="flex items-center gap-3 rounded-full border border-line px-1 py-1">
                            <button
                              type="button" aria-label="Diminuir quantidade"
                              disabled={busyId !== null}
                              onClick={() => apply(g, n - 1)}
                              className="flex h-7 w-7 items-center justify-center rounded-full bg-softbg text-base font-bold text-ink"
                            >
                              −
                            </button>
                            <span className="text-sm font-extrabold text-ink">{n}</span>
                            <button
                              type="button" aria-label="Aumentar quantidade"
                              disabled={busyId !== null || n >= g.maxSelectable}
                              onClick={() => apply(g, n + 1)}
                              className="flex h-7 w-7 items-center justify-center rounded-full bg-softbg text-base font-bold text-ink disabled:opacity-35"
                            >
                              +
                            </button>
                          </span>
                        )}
                      </div>
                    )}
                  </div>
                );
              })}
            </div>
          ) : (
          <div className="grid grid-cols-2 gap-3 md:grid-cols-3">
            {section.gifts.map((g) => {
              const n = qty[g.id] ?? 0;
              const on = n > 0;
              return (
                <div
                  key={g.id}
                  className={`flex flex-col overflow-hidden rounded-[18px] bg-white transition-all ${
                    on
                      ? "border-2 border-brand shadow-[0_10px_26px_rgba(93,119,164,0.20)]"
                      : "border-[1.5px] border-line"
                  }`}
                >
                  <div className="relative h-28 bg-softbg">
                    {g.imageUrl ? (
                      // eslint-disable-next-line @next/next/no-img-element
                      <img src={g.imageUrl} alt={g.name} className="h-full w-full object-cover" />
                    ) : (
                      <div className="flex h-full items-center justify-center text-brandsoft">
                        <svg width="34" height="34" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.6" strokeLinecap="round" strokeLinejoin="round">
                          <rect x="3.5" y="8" width="17" height="12" rx="2" /><path d="M3.5 12h17M12 8v12M12 8s-1.5-4-4.2-4C5.6 4 5 5.5 5 6.3 5 7.6 6.4 8 8 8h4zm0 0s1.5-4 4.2-4c2.2 0 2.8 1.5 2.8 2.3C19 7.6 17.6 8 16 8h-4z" />
                        </svg>
                      </div>
                    )}
                    <button
                      type="button"
                      aria-label={on ? `Remover ${g.name}` : `Escolher ${g.name}`}
                      disabled={busyId !== null}
                      onClick={() => apply(g, on ? 0 : 1)}
                      className={`absolute right-2 top-2 flex h-[30px] w-[30px] items-center justify-center rounded-full text-[15px] font-extrabold shadow-[0_2px_8px_rgba(45,45,70,0.18)] ${
                        on ? "bg-brand text-white" : "bg-white text-inkmuted"
                      }`}
                    >
                      {on ? "✓" : "+"}
                    </button>
                  </div>
                  <div className="flex flex-1 flex-col px-3 pb-3 pt-2.5">
                    <div className="font-label text-[13.5px] font-extrabold leading-tight text-ink">{g.name}</div>
                    {g.description && (
                      <div className="mt-1 text-[11.5px] leading-[1.35] text-inkmuted">{g.description}</div>
                    )}
                    {g.priceCents != null && (
                      <div className="mt-1 text-[11.5px] font-bold text-inkmuted">{formatPrice(g.priceCents)}</div>
                    )}
                    {g.storeUrl && (
                      <a
                        href={g.storeUrl} target="_blank" rel="noreferrer"
                        onClick={(e) => e.stopPropagation()}
                        className="mt-2 inline-block text-[11.5px] font-bold text-brand"
                      >
                        Ver na loja ↗
                      </a>
                    )}
                    {on && g.maxSelectable > 1 && (
                      <div className="mt-2.5 flex items-center justify-between rounded-full border border-line px-1 py-1">
                        <button
                          type="button" aria-label="Diminuir quantidade"
                          disabled={busyId !== null}
                          onClick={() => apply(g, n - 1)}
                          className="flex h-7 w-7 items-center justify-center rounded-full bg-softbg text-base font-bold text-ink"
                        >
                          −
                        </button>
                        <span className="text-sm font-extrabold text-ink">{n}</span>
                        <button
                          type="button" aria-label="Aumentar quantidade"
                          disabled={busyId !== null || n >= g.maxSelectable}
                          onClick={() => apply(g, n + 1)}
                          className="flex h-7 w-7 items-center justify-center rounded-full bg-softbg text-base font-bold text-ink disabled:opacity-35"
                        >
                          +
                        </button>
                      </div>
                    )}
                  </div>
                </div>
              );
            })}
          </div>
          )}
        </section>
      ))}

      {toast && (
        <div
          className={`pointer-events-none sticky z-20 flex justify-center px-5 ${
            showContinue ? "bottom-24" : "bottom-6"
          }`}
        >
          <div className="rounded-full bg-ink px-4 py-2.5 text-[13px] font-semibold text-white shadow-lg">
            {toast}
          </div>
        </div>
      )}

      {showContinue ? (
        <FixedCta>
          <button type="button" onClick={() => router.push("/confirmacao")} className="btn-primary">
            {count > 0 ? `Finalizar (${count})` : "Finalizar sem presente"}
          </button>
        </FixedCta>
      ) : (
        <div className="pb-8" />
      )}
    </div>
  );
}
