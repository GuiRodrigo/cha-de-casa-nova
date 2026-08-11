"use client";

import { useRouter } from "next/navigation";
import { useCallback, useEffect, useRef, useState } from "react";
import { setGift } from "@/app/actions";
import type { GiftSection, GiftView } from "@/lib/gift-types";

/** O salvamento real é rápido demais para ser percebido; sem isso o convidado
 *  não tem certeza de que a escolha foi registrada.
 *  Exportado porque o `RemoveGiftButton` do resumo aplica o mesmo piso. */
export const MIN_FEEDBACK_MS = 1000;

/** Mensagens por erro de `setGift`. Exportadas para que toda chamada da action
 *  fale a mesma língua — a grade (toast) e o resumo (aviso no próprio item). */
export const GIFT_ERROR_MESSAGES = {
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
  // Espelha `quantities`, atualizado em todo lugar que chama `setQuantities`.
  // `apply` lê `anterior` daqui em vez do estado: assim seu valor de rollback
  // reflete a última quantidade conhecida mesmo se `apply` for chamado de uma
  // closure antiga (ver useCallback abaixo, que não depende mais de `quantities`).
  const quantitiesRef = useRef<Record<string, number>>(quantities);
  const toastTimer = useRef<ReturnType<typeof setTimeout> | null>(null);

  const updateQuantities = useCallback((updater: (prev: Record<string, number>) => Record<string, number>) => {
    setQuantities((prev) => {
      const next = updater(prev);
      quantitiesRef.current = next;
      return next;
    });
  }, []);

  // `serverSignature` dá ao efeito uma dependência estável por VALOR: o objeto
  // devolvido por `quantitiesOf(sections)` tem identidade nova a cada render,
  // então dependemos da string (JSON.stringify) para só disparar o efeito
  // quando o conteúdo muda de fato — sem isso, viraria loop de render. Por
  // isso o efeito lê de volta com `JSON.parse(serverSignature)` em vez de
  // chamar `quantitiesOf(sections)` de novo: são a mesma informação (a
  // assinatura É a serialização dessas quantidades), mas ler `sections`
  // diretamente no efeito criaria uma dependência oculta nele e reabriria o
  // mesmo loop de render que a serialização existe para evitar — não troque
  // um pelo outro achando que é uma simplificação.
  const serverSignature = JSON.stringify(quantitiesOf(sections));
  // `syncTick` força uma nova checagem quando a última operação em voo termina,
  // mesmo que `serverSignature` não tenha mudado desde a última vez que o
  // efeito rodou: sem isso, uma atualização do servidor que chegou enquanto
  // havia outra operação em voo (e por isso foi pulada) pode nunca ser
  // reaplicada, caso a leitura seguinte do servidor coincida por valor com a
  // que já estava presente da vez em que o efeito rodou (e foi ignorada).
  const [syncTick, setSyncTick] = useState(0);
  // Marca quando o efeito acima é pulado por haver operação em voo: só nesse
  // caso vale a pena forçar uma nova checagem depois. Sem essa guarda, todo
  // `router.refresh()` bem-sucedido dispararia um tick mesmo quando a
  // assinatura não tinha nada de novo — e o efeito reaplicaria a assinatura
  // ANTIGA (o refresh ainda não chegou), fazendo a seleção recém-confirmada
  // piscar de volta para o valor anterior até o payload novo chegar.
  const missedSyncRef = useRef(false);
  useEffect(() => {
    // No preview, `setGift` nunca grava nada: o servidor sempre devolve zero.
    // Se este efeito aplicasse essa leitura, apagaria a marcação simulada e a
    // tela pareceria quebrada para quem está avaliando o site pelo "Ver
    // site". Por isso a sincronização é pulada por completo em preview — e,
    // como não existe dado novo do servidor para reaplicar depois, não faz
    // sentido marcar `missedSyncRef` neste caminho.
    if (isPreview) return;
    if (inFlightRef.current > 0) {
      missedSyncRef.current = true;
      return;
    }
    updateQuantities(() => JSON.parse(serverSignature) as Record<string, number>);
  }, [isPreview, serverSignature, syncTick, updateQuantities]);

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

      const anterior = quantitiesRef.current[gift.id] ?? 0;
      updateQuantities((q) => ({ ...q, [gift.id]: next }));

      const encerrar = () => {
        busyRef.current.delete(gift.id);
        inFlightRef.current -= 1;
        setSavingIds((ids) => ids.filter((id) => id !== gift.id));
        if (inFlightRef.current === 0 && !isPreview) {
          // Um único refresh, quando a última operação termina: evita que o
          // retorno de um item sobrescreva o estado otimista de outro.
          router.refresh();
          // Só força uma reavaliação do efeito de sincronização se uma
          // atualização do servidor foi de fato pulada enquanto esta ou outra
          // operação estava em voo (ver `missedSyncRef` acima). No caminho
          // feliz sem pulos isso não dispara, então não há piscada.
          if (missedSyncRef.current) {
            missedSyncRef.current = false;
            setSyncTick((t) => t + 1);
          }
        }
      };

      void (async () => {
        const espera = new Promise((r) => setTimeout(r, MIN_FEEDBACK_MS));
        try {
          const [res] = await Promise.all([setGift(gift.id, next), espera]);
          if (!res.ok) {
            updateQuantities((q) => ({ ...q, [gift.id]: anterior }));
            showToast(GIFT_ERROR_MESSAGES[res.error]);
          }
        } catch {
          await espera;
          updateQuantities((q) => ({ ...q, [gift.id]: anterior }));
          showToast(GIFT_ERROR_MESSAGES.generic);
        } finally {
          encerrar();
        }
      })();
    },
    [isPreview, router, showToast, updateQuantities]
  );

  const isSaving = useCallback((giftId: string) => savingIds.includes(giftId), [savingIds]);
  const selectedCount = Object.values(quantities).filter((n) => n > 0).length;

  return { quantities, isSaving, toast, apply, selectedCount };
}
