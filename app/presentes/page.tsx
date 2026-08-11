import Link from "next/link";
import { GiftBrowser } from "@/components/guest/gifts/gift-browser";
import { PixCard } from "@/components/guest/pix-card";
import { PreviewBanner } from "@/components/guest/preview-banner";
import { getGiftSections, getSettings, requireInvite } from "@/lib/guest-data";

export default async function PresentesPage({
  searchParams,
}: {
  searchParams: Promise<{ de?: string }>;
}) {
  const { invite, isPreview } = await requireInvite("presentes");
  const sp = await searchParams;
  const daConfirmacao = sp.de === "confirmacao";
  const backHref = daConfirmacao ? "/confirmacao" : "/convite";
  const concludeHref = daConfirmacao ? "/presentes/resumo?de=confirmacao" : "/presentes/resumo";
  const sections = await getGiftSections(invite.id);
  const settings = await getSettings();

  return (
    <main className="shell flex flex-1 flex-col px-5 pt-14">
      <PreviewBanner />
      <div className="px-1">
        <Link href={backHref} className="btn-back">← Voltar</Link>
        <h1 className="mt-5 font-display text-[28px] font-semibold text-ink">Lista de presentes</h1>
        <p className="mt-1 text-[13.5px] leading-relaxed text-inkmuted">
          Toque para escolher. Dá para mudar de ideia quando quiser.
        </p>
        <PixCard settings={settings} />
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
        <GiftBrowser sections={sections} isPreview={isPreview} concludeHref={concludeHref} />
      ) : (
        <div className="mt-10 flex flex-col gap-6 px-1">
          <p className="text-center text-sm text-inkmuted">
            A lista de presentes está vazia por enquanto.
          </p>
          <Link href={backHref} className="btn-ghost">← Voltar</Link>
        </div>
      )}
    </main>
  );
}
