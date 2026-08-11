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
    const temCoords = settings.maps_lat != null && settings.maps_lng != null;
    // Com coordenada o embed mostra o ponto exato; sem ela, cai na busca pelo endereço.
    const embedSrc = temCoords
      ? `https://www.google.com/maps?q=${settings.maps_lat},${settings.maps_lng}&z=17&output=embed`
      : `https://www.google.com/maps?q=${q}&output=embed`;
    const abrirHref =
      settings.maps_url ||
      (temCoords
        ? `https://www.google.com/maps/search/?api=1&query=${settings.maps_lat},${settings.maps_lng}`
        : `https://www.google.com/maps/search/?api=1&query=${q}`);
    rows.push(
      <Row key="where" icon={icons.pin} title="Onde">
        {settings.address}
        <div className="relative mt-3.5 h-[150px] overflow-hidden rounded-xl border border-line bg-softbg">
          <iframe
            title="Mapa do local"
            src={embedSrc}
            loading="lazy"
            // pointer-events-none: sem isso o iframe engole o toque e abre o mapa
            // navegável do Google; com isso o quadro inteiro vira o link cadastrado.
            className="pointer-events-none h-full w-full border-0"
            referrerPolicy="no-referrer-when-downgrade"
          />
          <a
            href={abrirHref}
            target="_blank"
            rel="noreferrer"
            // Superconjunto do texto visível: controle por voz ("clicar em
            // Abrir no mapa") precisa casar com o nome acessível (WCAG 2.5.3).
            aria-label="Abrir no mapa: ver o local no Google Maps"
            className="absolute inset-0 flex items-end justify-end p-2"
          >
            <span className="rounded-[9px] bg-white px-3 py-1.5 text-[11px] font-bold text-brand shadow-[0_2px_8px_rgba(45,45,70,0.12)]">
              Abrir no mapa →
            </span>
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
    <div className="divide-y divide-line rounded-app border border-line">
      {rows}
    </div>
  );
}
