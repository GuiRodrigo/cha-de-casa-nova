"use client";

import { useRouter } from "next/navigation";
import { useState } from "react";
import { setGift } from "@/app/actions";

export function RemoveGiftButton({ giftId, giftName }: { giftId: string; giftName: string }) {
  const router = useRouter();
  const [removendo, setRemovendo] = useState(false);

  return (
    <button
      type="button"
      disabled={removendo}
      aria-label={`Remover ${giftName} da sua lista`}
      onClick={() => {
        setRemovendo(true);
        void (async () => {
          await Promise.all([setGift(giftId, 0), new Promise((r) => setTimeout(r, 1000))]);
          router.refresh();
          setRemovendo(false);
        })();
      }}
      className="ml-auto font-label text-[10.5px] font-extrabold text-red-700 disabled:opacity-40"
    >
      {removendo ? "Removendo…" : "Remover"}
    </button>
  );
}
