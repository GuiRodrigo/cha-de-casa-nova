"use client";

import { useRouter } from "next/navigation";
import { useCallback, useEffect, useRef, useState } from "react";
import { setGift } from "@/app/actions";
import type { GiftSection, GiftView } from "@/lib/gift-types";

/** O salvamento real é rápido demais para ser percebido; sem isso o convidado
 *  não tem certeza de que a escolha foi registrada. */
const MIN_FEEDBACK_MS = 1000;

const TOAST_MESSAGES = {
  sold_out: "Esse presente acabou de esgotar 😢",
  unavailable: "Esse presente não está mais disponível",
  generic: "Não deu certo. Tente de novo.",
} as const;

function quantitiesOf(sections: GiftSection[]): Record<string, number> {
  return Object.fromEntries(sections.flatMap((s) => s.gifts).map((g) => [g.id, g.myQuantity]));
}

export function useGiftSelection({
  sections,
  isPreview,
}: {
  sections: GiftSection[];
  isPreview: boolean;
}) {
  const router = useRouter();
  const [quantities, setQuantities] = useState<Record<string, number>>(() => quantitiesOf(sections));
  const [savingIds, setSavingIds] = useState<string[]>([]);
  const [toast, setToast] = useState<string | null>(null);
  const busyRef = useRef<Set<string>>(new Set());
  const inFlightRef = useRef(0);
  const toastTimer = useRef<ReturnType<typeof setTimeout> | null>(null);

  // Quando o servidor devolve dados novos e nada está em voo, o servidor manda.
  const serverSignature = JSON.stringify(quantitiesOf(sections));
  useEffect(() => {
    if (inFlightRef.current > 0) return;
    setQuantities(JSON.parse(serverSignature) as Record<string, number>);
  }, [serverSignature]);

  useEffect(() => () => { if (toastTimer.current) clearTimeout(toastTimer.current); }, []);

  const showToast = useCallback((msg: string) => {
    setToast(msg);
    if (toastTimer.current) clearTimeout(toastTimer.current);
    toastTimer.current = setTimeout(() => setToast(null), 3000);
  }, []);

  const apply = useCallback(
    (gift: GiftView, next: number) => {
      if (busyRef.current.has(gift.id)) return;
      busyRef.current.add(gift.id);
      inFlightRef.current += 1;
      setSavingIds((ids) => [...ids, gift.id]);

      const anterior = quantities[gift.id] ?? 0;
      setQuantities((q) => ({ ...q, [gift.id]: next }));

      const encerrar = () => {
        busyRef.current.delete(gift.id);
        inFlightRef.current -= 1;
        setSavingIds((ids) => ids.filter((id) => id !== gift.id));
        // Um único refresh, quando a última operação termina: evita que o
        // retorno de um item sobrescreva o estado otimista de outro.
        if (inFlightRef.current === 0 && !isPreview) router.refresh();
      };

      void (async () => {
        const espera = new Promise((r) => setTimeout(r, MIN_FEEDBACK_MS));
        try {
          const [res] = await Promise.all([setGift(gift.id, next), espera]);
          if (!res.ok) {
            setQuantities((q) => ({ ...q, [gift.id]: anterior }));
            showToast(TOAST_MESSAGES[res.error]);
          }
        } catch {
          await espera;
          setQuantities((q) => ({ ...q, [gift.id]: anterior }));
          showToast(TOAST_MESSAGES.generic);
        } finally {
          encerrar();
        }
      })();
    },
    [isPreview, quantities, router, showToast]
  );

  const isSaving = useCallback((giftId: string) => savingIds.includes(giftId), [savingIds]);
  const selectedCount = Object.values(quantities).filter((n) => n > 0).length;

  return { quantities, isSaving, toast, apply, selectedCount };
}
