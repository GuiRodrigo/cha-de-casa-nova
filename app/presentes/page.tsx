import Link from "next/link";
import { GiftGrid } from "@/components/guest/gift-grid";
import { PreviewBanner } from "@/components/guest/preview-banner";
import { getGiftSections, requireInvite } from "@/lib/guest-data";

export default async function PresentesPage() {
  const { invite } = await requireInvite();
  const sections = await getGiftSections(invite.id);

  return (
    <main className="shell flex flex-1 flex-col px-5 pt-14">
      <PreviewBanner />
      <div className="px-1">
        <Link href="/presenca" className="btn-back">← Voltar</Link>
        <h1 className="mt-5 font-display text-[28px] font-semibold text-ink">Lista de presentes</h1>
        <p className="mt-1 text-[13.5px] leading-relaxed text-inkmuted">
          Escolha quantos quiser — ou nenhum. Fique totalmente à vontade.
        </p>
      </div>
      {sections.length > 0 ? (
        <GiftGrid sections={sections} />
      ) : (
        <div className="mt-10 flex flex-col gap-6 px-1">
          <p className="text-center text-sm text-inkmuted">
            A lista de presentes está vazia por enquanto — sua presença já é o presente.
          </p>
          <Link href="/confirmacao" className="btn-ghost">Continuar</Link>
        </div>
      )}
    </main>
  );
}
