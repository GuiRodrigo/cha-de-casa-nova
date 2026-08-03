const SLUG_ALPHABET = "abcdefghjkmnpqrstuvwxyz23456789";
export const SLUG_LENGTH = 8;

function cryptoRandom(): number {
  const buf = new Uint32Array(1);
  crypto.getRandomValues(buf);
  return buf[0] / 2 ** 32;
}

export function generateSlug(random: () => number = cryptoRandom): string {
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
