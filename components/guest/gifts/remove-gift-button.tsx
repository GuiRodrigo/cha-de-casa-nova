"use client";

import { useRouter } from "next/navigation";
import { useState } from "react";
import { setGift } from "@/app/actions";
import { GIFT_ERROR_MESSAGES, MIN_FEEDBACK_MS } from "./use-gift-selection";

export function RemoveGiftButton({ giftId, giftName }: { giftId: string; giftName: string }) {
  const router = useRouter();
  const [removendo, setRemovendo] = useState(false);
  const [erro, setErro] = useState<string | null>(null);

  const remover = () => {
    setRemovendo(true);
    setErro(null);
    void (async () => {
      // Mesmo piso de 1 segundo da grade: sem ele a remoção pisca e o convidado
      // não tem certeza de que aconteceu.
      const espera = new Promise((r) => setTimeout(r, MIN_FEEDBACK_MS));
      try {
        const [res] = await Promise.all([setGift(giftId, 0), espera]);
        // `unselect_gift` apaga incondicionalmente, então na prática só sobra o
        // erro genérico aqui — mas o retorno é tratado inteiro para o item não
        // sumir da tela sem ter sumido do banco.
        if (res.ok) router.refresh();
        else setErro(GIFT_ERROR_MESSAGES[res.error]);
      } catch {
        // Falha de rede: sem este catch a promise rejeitava dentro do `void` e o
        // botão ficava preso em "Removendo…" até recarregar a página.
        await espera;
        setErro(GIFT_ERROR_MESSAGES.generic);
      } finally {
        setRemovendo(false);
      }
    })();
  };

  return (
    <span className="ml-auto flex flex-col items-end gap-0.5">
      <button
        type="button"
        disabled={removendo}
        aria-label={`Remover ${giftName} da sua lista`}
        onClick={remover}
        className="font-label text-[10.5px] font-extrabold text-red-600 disabled:opacity-40"
      >
        {removendo ? "Removendo…" : "Remover"}
      </button>
      {erro && (
        <span role="alert" className="text-right text-[11px] font-semibold leading-tight text-red-600">
          {erro}
        </span>
      )}
    </span>
  );
}
