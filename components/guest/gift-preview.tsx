import Link from "next/link";
import type { GiftView } from "@/lib/gift-types";

function MiniTile({ gift, escolhido }: { gift: GiftView; escolhido: boolean }) {
  return (
    <div
      className={`flex h-16 flex-col justify-between rounded-[12px] border-2 p-2 ${
        escolhido ? "border-brand bg-softbg/60" : "border-line bg-white"
      }`}
    >
      <span
        className={`flex flex-1 items-center text-[11.5px] leading-[1.2] ${
          escolhido ? "font-extrabold text-brand" : "font-semibold text-ink"
        }`}
      >
        <span className="line-clamp-2">{gift.name}</span>
      </span>
      {escolhido && (
        <span className="font-label text-[9.5px] font-extrabold text-brand">
          {gift.myQuantity > 1 ? `✓ ${gift.myQuantity} unidades` : "✓ Escolhido"}
        </span>
      )}
    </div>
  );
}

export function GiftPreview({
  chosen,
  sample,
  total,
}: {
  chosen: GiftView[];
  sample: GiftView[];
  total: number;
}) {
  if (total === 0) return null;
  const mostrando = chosen.length > 0 ? chosen : sample;
  const temEscolha = chosen.length > 0;

  return (
    <section className="mt-6">
      <div className="flex items-baseline gap-2">
        <h3 className="font-display text-[17px] font-semibold text-ink">
          {temEscolha ? "Seus presentes" : "Lista de presentes"}
        </h3>
        <Link href="/presentes" className="ml-auto font-label text-[11px] font-extrabold text-brand">
          Ver todos →
        </Link>
      </div>
      {!temEscolha && (
        <p className="mt-1 text-[12.5px] leading-relaxed text-inkmuted">
          São {total} sugestões para a casa nova. Escolha quantas quiser — ou nenhuma.
        </p>
      )}
      <div className="mt-2.5 grid grid-cols-2 gap-2">
        {mostrando.map((g) => (
          <MiniTile key={g.id} gift={g} escolhido={temEscolha} />
        ))}
      </div>
      <Link href="/presentes" className="btn-ghost mt-2.5">
        {temEscolha ? "Escolher mais presentes" : "Ver lista de presentes"}
      </Link>
    </section>
  );
}
