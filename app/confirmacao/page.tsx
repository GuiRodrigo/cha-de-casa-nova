import { redirect } from "next/navigation";
import Link from "next/link";
import { PreviewBanner } from "@/components/guest/preview-banner";
import { formatDayMonth } from "@/lib/format";
import { getSelectedGifts, getSettings, requireInvite } from "@/lib/guest-data";

export default async function ConfirmacaoPage() {
  const { invite, members, isPreview } = await requireInvite();
  const displayGroup = isPreview
    ? members.map((g) => ({ ...g, confirmed_at: g.confirmed_at ?? new Date().toISOString() }))
    : members;
  const anyAnswer = displayGroup.some((g) => g.confirmed_at || g.declined_at);
  if (!anyAnswer) redirect("/presenca");

  const confirmed = displayGroup.filter((g) => g.confirmed_at);
  const anyConfirmed = confirmed.length > 0;
  const settings = await getSettings();
  const eventDay = settings?.event_date ? formatDayMonth(settings.event_date) : null;
  const chosen = isPreview ? [] : await getSelectedGifts(invite.id);

  return (
    <>
      <PreviewBanner />
      <main className="shell flex flex-1 flex-col items-center justify-center px-7 py-10 text-center">
        <div className="flex h-[84px] w-[84px] items-center justify-center rounded-full border-[1.5px] border-brandsoft bg-softbg text-brand">
          <svg width="38" height="38" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.7" strokeLinecap="round" strokeLinejoin="round">
            <path d="M5 12.5l4.5 4.5L19 7" />
          </svg>
        </div>
        <h1 className="mt-6 font-display text-[30px] font-semibold leading-[1.1] text-ink">
          {anyConfirmed ? "Presença confirmada" : "Resposta enviada"}
        </h1>
        <p className="mt-2.5 max-w-[280px] text-sm leading-[1.55] text-inkmuted">
          {anyConfirmed
            ? `Tudo certo, já anotamos aqui.${eventDay ? ` Nos vemos no dia ${eventDay}.` : ""}`
            : "Obrigado por avisar que não vão poder ir — vamos sentir a falta de vocês."}
        </p>

        <div className="mt-6 w-full rounded-app bg-softbg p-[18px] text-left">
          {anyConfirmed && (
            <div className="py-1.5">
              <div className="text-[13px] text-inkmuted">Presença confirmada de</div>
              <div className="mt-2 flex flex-wrap gap-1.5">
                {confirmed.map((g) => (
                  <span key={g.id} className="rounded-full bg-brandsoft px-3 py-1.5 font-label text-[11.5px] font-bold text-brand">
                    {g.name}
                  </span>
                ))}
              </div>
            </div>
          )}
          <div className={anyConfirmed ? "mt-2 border-t border-line py-1.5 pt-3" : "py-1.5"}>
            <div className="text-[13px] text-inkmuted">Presentes escolhidos</div>
            {chosen.length > 0 ? (
              <div className="mt-2 flex flex-wrap gap-1.5">
                {chosen.map((s) => (
                  <span key={s.id} className="rounded-full bg-brandsoft px-3 py-1.5 font-label text-[11.5px] font-bold text-brand">
                    {s.name}
                    {s.quantity > 1 ? ` ×${s.quantity}` : ""}
                  </span>
                ))}
              </div>
            ) : (
              <div className="mt-1 text-[13px] leading-relaxed text-inkmuted">
                {isPreview
                  ? "No modo de visualização os presentes não são guardados — no site real, o que o convidado escolher aparece aqui."
                  : "Nenhum por enquanto."}
              </div>
            )}
            <Link
              href="/presentes?de=confirmacao"
              className="mt-2.5 inline-block text-[13px] font-bold text-brand"
            >
              {chosen.length > 0 ? "Ver ou editar presentes →" : "Escolher presentes →"}
            </Link>
          </div>
        </div>

        <div className="mt-7 w-full">
          <Link href="/convite" className="btn-primary">Voltar para o início</Link>
        </div>
      </main>
    </>
  );
}
