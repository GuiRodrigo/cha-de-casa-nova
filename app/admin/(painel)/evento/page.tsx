import { EventSettingsForm } from "@/components/admin/event-settings-form";
import { PasswordForm } from "@/components/admin/password-form";
import { PixSettingsForm } from "@/components/admin/pix-settings-form";
import { SiteFaviconForm, SitePhotoGroup } from "@/components/admin/site-photo-form";
import { requireAdmin } from "@/lib/admin-data";
import { getSettings, siteText } from "@/lib/guest-data";
import { PHOTO_GROUPS, SLOT_COLUMNS } from "@/lib/site-photos";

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
      {PHOTO_GROUPS.map((group) => (
        <SitePhotoGroup
          key={group.title}
          title={group.title}
          mobile={group.mobile}
          desktop={group.desktop}
          data={{
            [group.mobile]: {
              url: (settings?.[SLOT_COLUMNS[group.mobile].url] as string | null) ?? null,
              sourceUrl: (settings?.[SLOT_COLUMNS[group.mobile].source] as string | null) ?? null,
            },
            [group.desktop]: {
              url: (settings?.[SLOT_COLUMNS[group.desktop].url] as string | null) ?? null,
              sourceUrl: (settings?.[SLOT_COLUMNS[group.desktop].source] as string | null) ?? null,
            },
          }}
        />
      ))}
      <SiteFaviconForm
        data={{
          url: settings?.favicon_url ?? null,
          sourceUrl: settings?.favicon_source_url ?? null,
        }}
      />
      <PasswordForm />
    </main>
  );
}
