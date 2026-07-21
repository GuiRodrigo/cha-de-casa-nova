import { redirect } from "next/navigation";
import { LoginForm } from "@/components/guest/login-form";
import { PreviewBanner } from "@/components/guest/preview-banner";
import { formatDateUpper } from "@/lib/format";
import { getSettings, siteText } from "@/lib/guest-data";
import { getSessionGuestId } from "@/lib/session";
import { createAdminClient } from "@/lib/supabase/admin";

export default async function LoginPage() {
  const guestId = await getSessionGuestId();
  if (guestId) {
    const { data } = await createAdminClient()
      .from("guests").select("id").eq("id", guestId).maybeSingle();
    if (data) redirect("/convite");
  }
  const settings = await getSettings();
  const couple = siteText(settings, "couple_names");
  const [nameA, nameB] = (couple ?? "").split("&").map((s) => s.trim());
  const hasHero = Boolean(settings?.hero_image_url);

  return (
    <main className="flex flex-1 flex-col">
      <PreviewBanner />
      <div className="relative h-[45dvh] min-h-[300px] shrink-0 bg-softbg">
        {settings?.hero_image_url && (
          // eslint-disable-next-line @next/next/no-img-element
          <img
            src={settings.hero_image_url} alt=""
            className="absolute inset-0 h-full w-full object-cover"
          />
        )}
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
          {siteText(settings, "login_hint") ?? "Identifique-se para confirmar sua presença e escolher um presente."}
        </p>
        <div className="mt-6 flex flex-1 flex-col">
          <LoginForm />
        </div>
      </div>
    </main>
  );
}
