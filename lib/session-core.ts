import { createHmac, timingSafeEqual } from "node:crypto";

function hmac(payload: string, secret: string): string {
  return createHmac("sha256", secret).update(payload).digest("base64url");
}

export function signSession(guestId: string, expiresAtMs: number, secret: string): string {
  const payload = `${guestId}.${expiresAtMs}`;
  return `${payload}.${hmac(payload, secret)}`;
}

export function verifySession(token: string, nowMs: number, secret: string): string | null {
  const parts = token.split(".");
  if (parts.length !== 3) return null;
  const [guestId, expStr, sig] = parts;
  const expected = hmac(`${guestId}.${expStr}`, secret);
  const a = Buffer.from(sig);
  const b = Buffer.from(expected);
  if (a.length !== b.length || !timingSafeEqual(a, b)) return null;
  const exp = Number(expStr);
  if (!guestId || !Number.isFinite(exp) || exp < nowMs) return null;
  return guestId;
}
