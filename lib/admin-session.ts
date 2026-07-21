import "server-only";
import { cookies } from "next/headers";
import { signSession, verifySession } from "./session-core";

const COOKIE_NAME = "admin_session";
const MAX_AGE_S = 60 * 60 * 24 * 7;
const PAYLOAD = "admin";

function secret(): string {
  const s = process.env.SESSION_SECRET;
  if (!s) throw new Error("SESSION_SECRET não configurado");
  return s;
}

export async function createAdminSession(): Promise<void> {
  const store = await cookies();
  store.set(COOKIE_NAME, signSession(PAYLOAD, Date.now() + MAX_AGE_S * 1000, secret()), {
    httpOnly: true,
    sameSite: "lax",
    secure: process.env.NODE_ENV === "production",
    maxAge: MAX_AGE_S,
    path: "/",
  });
}

export async function isAdminSessionValid(): Promise<boolean> {
  const token = (await cookies()).get(COOKIE_NAME)?.value;
  if (!token) return false;
  return verifySession(token, Date.now(), secret()) === PAYLOAD;
}

export async function destroyAdminSession(): Promise<void> {
  (await cookies()).delete(COOKIE_NAME);
}
