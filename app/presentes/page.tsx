import Link from "next/link";
import { GiftGrid } from "@/components/guest/gift-grid";
import { PreviewBanner } from "@/components/guest/preview-banner";
import { getGiftSections, requireInvite } from "@/lib/guest-data";

export default async function PresentesPage({
  searchParams,
}: {
  searchParams: Promise<{ fluxo?: string; de?: string }>;
}) {
  const { invite } = await requireInvite("presentes");
  const sp = await searchParams;
  const inFlow = sp.fluxo === "1";
  const backHref = inFlow ? "/presenca" : sp.de === "confirmacao" ? "/confirmacao" : "/convite";
  const sections = await getGiftSections(invite.id);

  return (
    <main className="shell flex flex-1 flex-col px-5 pt-14">
      <PreviewBanner />
      <div className="px-1">
        <Link href={backHref} className="btn-back">← Voltar</Link>
        <h1 className="mt-5 font-display text-[28px] font-semibold text-ink">Lista de presentes</h1>
        <p className="mt-1 text-[13.5px] leading-relaxed text-inkmuted">
          Escolha quantos quiser — ou nenhum. Fique totalmente à vontade.
        </p>
        <div className="mt-4 flex items-center justify-between gap-3 rounded-app border-[1.5px] border-line bg-white px-4 py-3">
          <span className="text-[12.5px] font-bold leading-snug text-inkmuted">
            Preferência de cores dos noivos
          </span>
          <span className="flex shrink-0 items-center gap-2" role="img" aria-label="Preto, cinza inox e marrom">
            <span title="Preto" className="h-[22px] w-[22px] rounded-full border border-black/10" style={{ background: "linear-gradient(145deg, #3b3735, #181513)" }} />
            <span title="Cinza inox" className="h-[22px] w-[22px] rounded-full border border-black/10" style={{ background: "linear-gradient(145deg, #c9cbcd, #8d9094)" }} />
            <span title="Marrom" className="h-[22px] w-[22px] rounded-full border border-black/10" style={{ background: "linear-gradient(145deg, #a8743c, #7a4a20)" }} />
          </span>
        </div>
      </div>
      {sections.length > 0 ? (
        <GiftGrid sections={sections} showContinue={inFlow} />
      ) : (
        <div className="mt-10 flex flex-col gap-6 px-1">
          <p className="text-center text-sm text-inkmuted">
            A lista de presentes está vazia por enquanto — sua presença já é o presente.
          </p>
          <Link href={inFlow ? "/confirmacao" : backHref} className="btn-ghost">
            {inFlow ? "Continuar" : "← Voltar"}
          </Link>
        </div>
      )}
    </main>
  );
}
