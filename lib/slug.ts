const SLUG_ALPHABET = "abcdefghjkmnpqrstuvwxyz23456789";
export const SLUG_LENGTH = 8;

export function generateSlug(random: () => number = Math.random): string {
  let out = "";
  for (let i = 0; i < SLUG_LENGTH; i++) {
    out += SLUG_ALPHABET[Math.floor(random() * SLUG_ALPHABET.length)];
  }
  return out;
}

export function isValidSlug(input: string): boolean {
  if (input.length !== SLUG_LENGTH) return false;
  for (const ch of input) {
    if (!SLUG_ALPHABET.includes(ch)) return false;
  }
  return true;
}
