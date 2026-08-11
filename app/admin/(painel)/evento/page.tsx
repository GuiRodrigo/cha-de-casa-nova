import { EventSettingsForm } from "@/components/admin/event-settings-form";
import { PasswordForm } from "@/components/admin/password-form";
import { PixSettingsForm } from "@/components/admin/pix-settings-form";
import { SitePhotoForm } from "@/components/admin/site-photo-form";
import { requireAdmin } from "@/lib/admin-data";
import { getSettings, siteText } from "@/lib/guest-data";

export default async function EventoPage() {
  await requireAdmin();
  const settings = await getSettings();
  return (
    <main className="shell flex flex-col gap-6 px-5 py-6">
      <h1 className="font-display text-xl font-semibold text-ink">Evento e site</h1>
      <EventSettingsForm
        defaults={{
          eventDate: settings?.event_date ?? "",
          eventTime: settings?.event_time?.slice(0, 5) ?? "",
          address: settings?.address ?? "",
          mapsUrl: settings?.maps_url ?? "",
          rsvpDeadline: settings?.rsvp_deadline ?? "",
          coupleNames: siteText(settings, "couple_names") ?? "",
          welcomeText: siteText(settings, "welcome_text") ?? "",
          message: siteText(settings, "message") ?? "",
          giftGateMessage: siteText(settings, "gift_gate_message") ?? "",
          pixMessage: siteText(settings, "pix_message") ?? "",
        }}
      />
      <PixSettingsForm
        defaults={{
          pixKey: settings?.pix_key ?? "",
          pixKeyType: settings?.pix_key_type ?? "",
          pixOwnerName: settings?.pix_owner_name ?? "",
          pixCity: settings?.pix_city ?? "",
        }}
      />
      <SitePhotoForm field="hero_image_url" label="Foto da capa" currentUrl={settings?.hero_image_url ?? null} />
      <SitePhotoForm field="home_image_url" label="Foto da home" currentUrl={settings?.home_image_url ?? null} />
      <SitePhotoForm field="favicon_url" label="Favicon" currentUrl={settings?.favicon_url ?? null} />
      <PasswordForm />
    </main>
  );
}
