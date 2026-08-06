export type GuestSlice = { id: string; name: string; group_id: string };
export type InviteMatch = { guestId: string; name: string; otherNames: string[] };

export const MIN_QUERY_LENGTH = 3;
export const MAX_RESULTS = 8;

const COMBINING_MARKS_REGEX = /[̀-ͯ]/g;

export function normalizeName(s: string): string {
  return s.normalize("NFD").replace(COMBINING_MARKS_REGEX, "").toLowerCase().trim();
}

export function searchInviteMatches(guests: GuestSlice[], query: string): InviteMatch[] {
  const q = normalizeName(query);
  if (q.length < MIN_QUERY_LENGTH) return [];
  const byGroup = new Map<string, GuestSlice[]>();
  for (const guest of guests) {
    const list = byGroup.get(guest.group_id) ?? [];
    list.push(guest);
    byGroup.set(guest.group_id, list);
  }
  const matches: InviteMatch[] = [];
  for (const guest of guests) {
    if (!normalizeName(guest.name).includes(q)) continue;
    const otherNames = (byGroup.get(guest.group_id) ?? [])
      .filter((m) => m.id !== guest.id)
      .map((m) => m.name);
    matches.push({ guestId: guest.id, name: guest.name, otherNames });
    if (matches.length >= MAX_RESULTS) break;
  }
  return matches;
}

export function formatNameList(names: string[]): string {
  if (names.length <= 1) return names[0] ?? "";
  return `${names.slice(0, -1).join(", ")} e ${names[names.length - 1]}`;
}

export function resolveDestino(destino: unknown): "/convite" | "/presentes" {
  return destino === "presentes" ? "/presentes" : "/convite";
}
