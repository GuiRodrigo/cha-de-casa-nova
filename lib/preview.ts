import "server-only";
import { cookies } from "next/headers";
import { isAdminSessionValid } from "./admin-session";

const COOKIE_NAME = "guest_preview";
const MAX_AGE_S = 60 * 60 * 2;

export async function enablePreview(): Promise<void> {
  (await cookies()).set(COOKIE_NAME, "1", {
    httpOnly: true,
    sameSite: "lax",
    secure: process.env.NODE_ENV === "production",
    maxAge: MAX_AGE_S,
    path: "/",
  });
}

export async function disablePreview(): Promise<void> {
  (await cookies()).delete(COOKIE_NAME);
}

export async function isPreviewActive(): Promise<boolean> {
  const on = (await cookies()).get(COOKIE_NAME)?.value === "1";
  return on && (await isAdminSessionValid());
}
