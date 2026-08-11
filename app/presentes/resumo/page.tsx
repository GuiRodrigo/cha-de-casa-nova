import Link from "next/link";
import { RemoveGiftButton } from "@/components/guest/gifts/remove-gift-button";
import { PixCard } from "@/components/guest/pix-card";
import { PreviewBanner } from "@/components/guest/preview-banner";
import { SwitchInvite } from "@/components/guest/switch-invite";
import { getSelectedGifts, getSettings, requireInvite } from "@/lib/guest-data";

export default async function ResumoPresentesPage({
  searchParams,
}: {
  searchParams: Promise<{ de?: string }>;
}) {
  const { invite, isPreview } = await requireInvite("presentes");
  const sp = await searchParams;
  const daConfirmacao = sp.de === "confirmacao";
  const voltarHref = daConfirmacao ? "/presentes?de=confirmacao" : "/presentes";
  const prontoHref = daConfirmacao ? "/confirmacao" : "/convite";
  // Única tela que pede `incluirInativos`: é a tela de edição, e o presente
  // desativado pelo admin precisa continuar removível (ver `getSelectedGifts`).
  const escolhidos = isPreview ? [] : await getSelectedGifts(invite.id, { incluirInativos: true });
  const settings = await getSettings();

  return (
    <>
      <PreviewBanner />
      <main className="shell flex flex-1 flex-col px-6 pb-8 pt-12">
        <div className="text-center">
          <div className="mx-auto flex h-14 w-14 items-center justify-center rounded-full border-[1.5px] border-brandsoft bg-softbg text-2xl">
            🎁
          </div>
          <h1 className="mt-4 font-display text-[26px] font-semibold leading-tight text-ink">
            Seus presentes
          </h1>
          <p className="mt-1.5 text-[13px] leading-relaxed text-inkmuted">
            {escolhidos.length > 0
              ? "Tudo já está salvo. Confira e, se quiser, tire algum da lista."
              : isPreview
                ? "No modo de visualização os presentes não são guardados — no site real, o que o convidado escolher aparece aqui."
                : "Você ainda não escolheu nenhum presente."}
          </p>
        </div>

        {escolhidos.length > 0 && (
          <ul className="mt-5 overflow-hidden rounded-app border-[1.5px] border-line">
            {escolhidos.map((g) => (
              <li key={g.id} className="flex items-center gap-2.5 border-t border-line px-3.5 py-3 first:border-t-0">
                <span className="text-[13px] font-bold text-ink">{g.name}</span>
                {g.quantity > 1 && (
                  <span className="rounded-full bg-softbg px-2 py-0.5 font-label text-[10px] font-extrabold text-brand">
                    {g.quantity} un
                  </span>
                )}
                <RemoveGiftButton giftId={g.id} giftName={g.name} />
              </li>
            ))}
          </ul>
        )}

        {escolhidos.length === 0 && <PixCard settings={settings} />}

        <div className="mt-6 flex flex-col gap-2.5">
          <Link href={voltarHref} className="btn-ghost">
            {escolhidos.length > 0 ? "← Voltar e escolher mais" : "← Ver a lista de presentes"}
          </Link>
          <Link href={prontoHref} className="btn-primary">Está tudo certo</Link>
        </div>

        <div className="mt-auto pt-8 text-center">
          <SwitchInvite variant="link" />
        </div>
      </main>
    </>
  );
}
