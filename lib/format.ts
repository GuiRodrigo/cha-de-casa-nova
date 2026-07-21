export function normalizePhone(input: string): string {
  return input.replace(/\D/g, "");
}

export function normalizeName(input: string): string {
  return input
    .trim()
    .toLowerCase()
    .normalize("NFD")
    .replace(/[\u0300-\u036f]/g, "")
    .replace(/\s+/g, " ");
}

export function formatPhoneMask(input: string): string {
  const d = normalizePhone(input).slice(0, 11);
  if (d.length <= 2) return d;
  if (d.length <= 7) return `(${d.slice(0, 2)}) ${d.slice(2)}`;
  return `(${d.slice(0, 2)}) ${d.slice(2, d.length - 4)}-${d.slice(-4)}`;
}

function midday(dateStr: string): Date {
  return new Date(`${dateStr}T12:00:00`);
}

export function formatFullDate(dateStr: string): string {
  const s = new Intl.DateTimeFormat("pt-BR", {
    weekday: "long", day: "numeric", month: "long",
  }).format(midday(dateStr));
  return s.charAt(0).toUpperCase() + s.slice(1);
}

export function formatDayMonth(dateStr: string): string {
  return new Intl.DateTimeFormat("pt-BR", { day: "numeric", month: "long" }).format(midday(dateStr));
}

export function formatDateUpper(dateStr: string): string {
  return formatDayMonth(dateStr).toUpperCase();
}

export function formatTime(timeStr: string): string {
  const [h, m] = timeStr.split(":");
  return `${Number(h)}h${m === "00" ? "" : m}`;
}

export function formatPrice(cents: number): string {
  const whole = cents % 100 === 0;
  return new Intl.NumberFormat("pt-BR", {
    style: "currency", currency: "BRL",
    minimumFractionDigits: whole ? 0 : 2,
    maximumFractionDigits: whole ? 0 : 2,
  }).format(cents / 100).replace(/\u00a0/g, " ");
}
