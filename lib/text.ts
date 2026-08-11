const COMBINING_MARKS_REGEX = /[̀-ͯ]/g;

/** Minúsculas, sem acento e sem espaço nas pontas — base de toda busca do site. */
export function normalizeText(s: string): string {
  return s.normalize("NFD").replace(COMBINING_MARKS_REGEX, "").toLowerCase().trim();
}
