import { normalizePhone } from "./format";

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

export type ConviteGuestInput = { id: string | null; name: string; phone: string; resetAnswer: boolean };

const GENERIC = "Não deu certo salvar. Tente de novo.";

export function parseConvitePayload(
  payloadJson: string,
  removedJson: string
): { ok: true; guests: ConviteGuestInput[]; removedIds: string[] } | { ok: false; error: string } {
  let raw: unknown;
  let removedRaw: unknown;
  try {
    raw = JSON.parse(payloadJson);
    removedRaw = JSON.parse(removedJson);
  } catch {
    return { ok: false, error: GENERIC };
  }
  if (!Array.isArray(raw) || !Array.isArray(removedRaw)) return { ok: false, error: GENERIC };
  if (raw.length === 0) return { ok: false, error: "O convite precisa de pelo menos um convidado." };
  const guests: ConviteGuestInput[] = [];
  for (const item of raw) {
    if (typeof item !== "object" || item === null) return { ok: false, error: GENERIC };
    const o = item as Record<string, unknown>;
    const name = typeof o.name === "string" ? o.name.trim() : "";
    const phone = typeof o.phone === "string" ? normalizePhone(o.phone) : "";
    const invalid = validateGuestInput(name, phone);
    if (invalid) return { ok: false, error: invalid };
    guests.push({
      id: typeof o.id === "string" && o.id ? o.id : null,
      name,
      phone,
      resetAnswer: o.resetAnswer === true,
    });
  }
  const removedIds = removedRaw.filter((x): x is string => typeof x === "string" && x.length > 0);
  return { ok: true, guests, removedIds };
}
