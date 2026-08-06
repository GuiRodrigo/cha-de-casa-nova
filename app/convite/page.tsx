import Link from "next/link";
import { FixedCta } from "@/components/guest/fixed-cta";
import { PreviewBanner } from "@/components/guest/preview-banner";
import { InfoCard } from "@/components/guest/info-card";
import { getSettings, requireInvite, siteText } from "@/lib/guest-data";

export default async function ConvitePage() {
  const { invite, members } = await requireInvite();
  const settings = await getSettings();
  const couple = siteText(settings, "couple_names");
  const welcome = siteText(settings, "welcome_text");
  const message = siteText(settings, "message");
  const answered = members.some((g) => g.confirmed_at || g.declined_at);

  return (
    <main className="flex flex-1 flex-col pb-2">
      <PreviewBanner />
      <div className="shell px-6 pt-14">
        <div className="text-[13px] text-inkmuted">Olá,</div>
        <h1 className="font-display text-[28px] font-semibold leading-[1.1] text-ink">{invite.name}</h1>
      </div>
      {settings?.home_image_url && (
        <div className="shell px-5 pt-4 md:max-w-none md:px-0 md:pt-2">
          <div className="h-[250px] overflow-hidden rounded-[20px] md:h-[320px] md:rounded-none">
            {/* eslint-disable-next-line @next/next/no-img-element */}
            <img src={settings.home_image_url} alt="" className="h-full w-full object-cover" />
          </div>
        </div>
      )}
      <div className="shell px-6 pt-5">
        {couple && (
          <h2 className="font-display text-[26px] font-semibold leading-[1.15] text-ink">{couple}</h2>
        )}
        <p className="mt-1 text-sm text-inkmuted">
          {welcome ?? "Estão de casa nova e querem você por perto para celebrar."}
        </p>
      </div>
      {settings && (
        <div className="shell mt-6 px-5">
          <InfoCard settings={settings} />
        </div>
      )}
      {message && (
        <div className="shell px-8 pt-8 text-center">
          <div className="mx-auto h-px w-[30px] bg-line" />
          <h3 className="mt-4 font-display text-[21px] font-semibold text-ink">Um recado nosso</h3>
          <p className="mt-2.5 font-display text-lg italic leading-[1.55] text-inkmuted">
            &ldquo;{message}&rdquo;
          </p>
        </div>
      )}
      <FixedCta>
        <div className="flex flex-col gap-2.5">
          <Link href="/presenca" className="btn-primary">
            {answered ? "Rever minha resposta" : "Confirmar presença"}
          </Link>
          <Link href="/presentes" className="btn-ghost">Ver lista de presentes</Link>
        </div>
      </FixedCta>
    </main>
  );
}
