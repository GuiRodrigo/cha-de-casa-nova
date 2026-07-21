import { formatDayMonth, formatFullDate, formatTime } from "@/lib/format";
import type { SettingsRow } from "@/lib/guest-data";

function Row({ icon, title, children }: { icon: React.ReactNode; title: string; children: React.ReactNode }) {
  return (
    <div className="flex gap-3.5 p-[18px]">
      <span className="mt-0.5 shrink-0 text-brand">{icon}</span>
      <div className="flex-1">
        <div className="label-upper">{title}</div>
        <div className="mt-1.5 text-[14.5px] leading-[1.45] text-ink">{children}</div>
      </div>
    </div>
  );
}

const icons = {
  calendar: (
    <svg width="19" height="19" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.6" strokeLinecap="round" strokeLinejoin="round">
      <rect x="3.5" y="5" width="17" height="15" rx="2" /><path d="M3.5 9.5h17M8 3v4M16 3v4" />
    </svg>
  ),
  pin: (
    <svg width="19" height="19" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.6" strokeLinecap="round" strokeLinejoin="round">
      <path d="M12 21s6.5-5.6 6.5-10.3A6.5 6.5 0 0 0 12 4a6.5 6.5 0 0 0-6.5 6.7C5.5 15.4 12 21 12 21z" /><circle cx="12" cy="10.5" r="2.3" />
    </svg>
  ),
  clock: (
    <svg width="19" height="19" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.6" strokeLinecap="round" strokeLinejoin="round">
      <circle cx="12" cy="12" r="8" /><path d="M12 8v4.2l2.8 1.8" />
    </svg>
  ),
};

export function InfoCard({ settings }: { settings: SettingsRow }) {
  const rows: React.ReactNode[] = [];

  if (settings.event_date) {
    rows.push(
      <Row key="when" icon={icons.calendar} title="Quando">
        {formatFullDate(settings.event_date)}
        {settings.event_time && (
          <>
            <br />a partir das {formatTime(settings.event_time)}
          </>
        )}
      </Row>
    );
  }

  if (settings.address) {
    const q = encodeURIComponent(settings.address);
    rows.push(
      <Row key="where" icon={icons.pin} title="Onde">
        {settings.address}
        <div className="relative mt-3.5 h-[150px] overflow-hidden rounded-xl border border-line bg-softbg">
          <iframe
            title="Mapa do local"
            src={`https://www.google.com/maps?q=${q}&output=embed`}
            loading="lazy"
            className="h-full w-full border-0"
            referrerPolicy="no-referrer-when-downgrade"
          />
          <a
            href={settings.maps_url || `https://www.google.com/maps/search/?api=1&query=${q}`}
            target="_blank" rel="noreferrer"
            className="absolute bottom-2 right-2 rounded-[9px] bg-white px-3 py-1.5 text-[11px] font-bold text-brand shadow-[0_2px_8px_rgba(45,45,70,0.12)]"
          >
            Abrir no mapa →
          </a>
        </div>
      </Row>
    );
  }

  if (settings.rsvp_deadline) {
    rows.push(
      <Row key="deadline" icon={icons.clock} title="Confirme até">
        {formatDayMonth(settings.rsvp_deadline)}
      </Row>
    );
  }

  if (rows.length === 0) return null;
  return (
    <div className="mx-5 divide-y divide-line rounded-app border border-line">
      {rows}
    </div>
  );
}
