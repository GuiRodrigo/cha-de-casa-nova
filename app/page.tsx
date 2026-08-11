import Link from "next/link";
import { redirect } from "next/navigation";
import { InviteSearch } from "@/components/guest/invite-search";
import { PreviewBanner } from "@/components/guest/preview-banner";
import { SitePhoto } from "@/components/site-photo";
import { formatDateUpper } from "@/lib/format";
import { getSettings, siteText } from "@/lib/guest-data";
import { resolveDestino } from "@/lib/invite-search";
import { isPreviewActive } from "@/lib/preview";
import { getSessionInviteId } from "@/lib/session";
import { createAdminClient } from "@/lib/supabase/admin";

export default async function EntradaPage({
  searchParams,
}: {
  searchParams: Promise<{ destino?: string }>;
}) {
  const { destino } = await searchParams;
  const inviteId = await getSessionInviteId();
  if (inviteId) {
    const { data } = await createAdminClient()
      .from("guest_groups").select("id").eq("id", inviteId).maybeSingle();
    if (data) redirect(resolveDestino(destino));
  }
  const isPreview = await isPreviewActive();
  const settings = await getSettings();
  const couple = siteText(settings, "couple_names");
  const [nameA, nameB] = (couple ?? "").split("&").map((s) => s.trim());
  const hasHero = Boolean(settings?.hero_image_url || settings?.hero_image_mobile_url);

  return (
    <main className="flex flex-1 flex-col">
      <PreviewBanner />
      <div className="relative h-[45dvh] min-h-[300px] shrink-0 bg-softbg">
        <SitePhoto
          mobileUrl={settings?.hero_image_mobile_url ?? null}
          desktopUrl={settings?.hero_image_url ?? null}
          className="absolute inset-0 h-full w-full object-cover"
        />
        {hasHero && (
          <div className="absolute inset-0 bg-gradient-to-b from-black/5 via-black/5 to-black/60" />
        )}
        <div className={`absolute inset-x-0 bottom-8 text-center ${hasHero ? "text-white" : "text-ink"}`}>
          <div className="font-label text-[11px] font-bold uppercase tracking-[0.32em] opacity-90">
            Chá de casa nova
          </div>
          {couple && (
            <h1 className="mt-2 font-display text-[40px] font-semibold leading-[1.05]">
              {nameB ? (
                <>
                  {nameA}
                  <br />
                  <span className="text-2xl font-normal opacity-90">&amp;</span>
                  <br />
                  {nameB}
                </>
              ) : (
                couple
              )}
            </h1>
          )}
          {settings?.event_date && (
            <div className="mt-3 font-label text-[13px] tracking-[0.14em] opacity-90">
              {formatDateUpper(settings.event_date)}
            </div>
          )}
        </div>
      </div>
      <div className="shell flex flex-1 flex-col px-6 pb-8 pt-7">
        <h2 className="font-display text-2xl font-semibold text-ink">Que bom te ver por aqui!</h2>
        <p className="mt-1.5 text-sm leading-relaxed text-inkmuted">
          {destino === "presentes"
            ? (siteText(settings, "gift_gate_message") ??
              "Para ver a lista de presentes, primeiro encontre o convite no seu nome aqui embaixo.")
            : "Busque seu nome para abrir seu convite — ou entre pelo link que você recebeu no WhatsApp."}
        </p>
        <InviteSearch destino={destino} />
        {isPreview && (
          <div className="mt-auto pt-6">
            <Link href="/convite" className="btn-primary">
              Continuar como convidado →
            </Link>
          </div>
        )}
      </div>
    </main>
  );
}
