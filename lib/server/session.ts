import "server-only";

import { cookies } from "next/headers";

import { decodeSession, encodeSession, type SessionData } from "./session-token";

// Two httpOnly cookies:
//  - tw_rep_token: the rep's VTEX ID token (used only to re-validate the user with VTEX ID).
//  - tw_rep_session: signed ids (user, team unit, acting-for contract).
// Neither is readable from browser JS.

export const TOKEN_COOKIE = "tw_rep_token";
export const SESSION_COOKIE = "tw_rep_session";
const DEFAULT_TTL = 8 * 60 * 60; // one working day

const secret = () => process.env.SESSION_SECRET?.trim() ?? "";

function cookieOptions(maxAge: number) {
  return {
    httpOnly: true,
    secure: process.env.NODE_ENV === "production",
    sameSite: "lax" as const,
    path: "/",
    maxAge,
  };
}

/** `token` is null for demo sessions (no VTEX ID token exists). */
export async function readSession(): Promise<{ data: SessionData; token: string | null } | null> {
  const jar = await cookies();
  const token = jar.get(TOKEN_COOKIE)?.value || null;
  const data = decodeSession(jar.get(SESSION_COOKIE)?.value, secret());
  if (!data) return null;
  if (!token && !data.demo) return null;
  return { data, token: data.demo ? null : token };
}

export async function writeSession(data: Omit<SessionData, "exp"> & { exp?: number }, token?: string, ttlSeconds = DEFAULT_TTL) {
  const jar = await cookies();
  const now = Math.floor(Date.now() / 1000);
  const exp = data.exp ?? now + ttlSeconds;
  const maxAge = Math.max(60, exp - now);
  jar.set(SESSION_COOKIE, encodeSession({ ...data, exp }, secret()), cookieOptions(maxAge));
  if (token) jar.set(TOKEN_COOKIE, token, cookieOptions(maxAge));
}

export async function clearSession() {
  const jar = await cookies();
  jar.set(SESSION_COOKIE, "", cookieOptions(0));
  jar.set(TOKEN_COOKIE, "", cookieOptions(0));
}
