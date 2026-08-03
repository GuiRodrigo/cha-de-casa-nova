import "server-only";
import { cookies } from "next/headers";
import { signSession, verifySession } from "./session-core";

const COOKIE_NAME = "invite_session";
const MAX_AGE_S = 60 * 60 * 24 * 30;

function secret(): string {
  const s = process.env.SESSION_SECRET;
  if (!s) throw new Error("SESSION_SECRET não configurado");
  return s;
}

export async function createInviteSession(inviteId: string): Promise<void> {
  const store = await cookies();
  store.set(COOKIE_NAME, signSession(inviteId, Date.now() + MAX_AGE_S * 1000, secret()), {
    httpOnly: true,
    sameSite: "lax",
    secure: process.env.NODE_ENV === "production",
    maxAge: MAX_AGE_S,
    path: "/",
  });
}

export async function getSessionInviteId(): Promise<string | null> {
  const token = (await cookies()).get(COOKIE_NAME)?.value;
  if (!token) return null;
  return verifySession(token, Date.now(), secret());
}

export async function destroySession(): Promise<void> {
  (await cookies()).delete(COOKIE_NAME);
}
