export function validateGuestInput(name: string, phoneDigits: string): string | null {
  if (name.trim().length < 2) return "Informe o nome completo.";
  if (phoneDigits.length < 10 || phoneDigits.length > 11) {
    return "Telefone precisa ter DDD + número (10 ou 11 dígitos).";
  }
  return null;
}

export function validateGiftLimits(totalLimit: number, maxPerGuest: number): string | null {
  const ok = (n: number) => Number.isInteger(n) && n >= 1;
  if (!ok(totalLimit) || !ok(maxPerGuest)) {
    return "Limites precisam ser números inteiros maiores que zero.";
  }
  return null;
}

export function parsePriceToCents(input: string): number | null | "invalid" {
  const trimmed = input.trim();
  if (!trimmed) return null;
  const cleaned = trimmed.replace(/[R$\s.]/g, "").replace(",", ".");
  const value = Number(cleaned);
  if (!Number.isFinite(value) || value < 0) return "invalid";
  return Math.round(value * 100);
}

const IMAGE_TYPES = new Set(["image/jpeg", "image/png", "image/webp"]);
const MAX_IMAGE_BYTES = 5 * 1024 * 1024;

export function validateImageMeta(type: string, size: number): string | null {
  if (!IMAGE_TYPES.has(type)) return "Use uma imagem JPG, PNG ou WebP.";
  if (size > MAX_IMAGE_BYTES) return "A imagem pode ter no máximo 5 MB.";
  return null;
}
