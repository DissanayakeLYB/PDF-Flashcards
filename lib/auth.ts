import { createHmac, timingSafeEqual } from "node:crypto";
import { cookies } from "next/headers";

export const AUTH_COOKIE = "pf_auth";
const SESSION_MAX_AGE = 60 * 60 * 24 * 30;

function safeEqual(a: string, b: string): boolean {
  const left = Buffer.from(a);
  const right = Buffer.from(b);
  return left.length === right.length && timingSafeEqual(left, right);
}

/** Expected cookie value: an HMAC of a fixed string keyed by APP_PASSWORD. */
export function authToken(): string {
  const password = process.env.APP_PASSWORD;
  if (!password) return "";
  return createHmac("sha256", `${password}:pdf-flashcards`).update("signed-in").digest("hex");
}

export function passwordMatches(input: string): boolean {
  const password = process.env.APP_PASSWORD;
  if (!password) return false;
  return safeEqual(input, password);
}

export async function isAuthed(): Promise<boolean> {
  const expected = authToken();
  if (!expected) return false;
  const value = (await cookies()).get(AUTH_COOKIE)?.value;
  if (!value) return false;
  return safeEqual(value, expected);
}

export function sessionCookie() {
  return {
    name: AUTH_COOKIE,
    value: authToken(),
    httpOnly: true,
    sameSite: "lax" as const,
    secure: process.env.NODE_ENV === "production",
    path: "/",
    maxAge: SESSION_MAX_AGE,
  };
}
