import { createHmac, timingSafeEqual } from "node:crypto";

// Signed session payload: base64url(JSON).base64url(HMAC-SHA256). Pure, so it is unit-tested.
// It holds ids only (no VTEX token, no personal data beyond the rep's login).

export interface SessionData {
  /** VTEX user id of the rep, from VTEX ID at sign-in. */
  userId: string;
  login: string;
  /** Sales Team org unit id at sign-in (re-read from VTEX on every authorization check). */
  teamUnitId: string;
  /** Contract the rep is ordering for, or null. */
  actingContractId: string | null;
  /** Signed in with the demo passcode: no VTEX ID token; every VTEX call uses the app key. */
  demo?: boolean;
  /** Expiry, epoch seconds. */
  exp: number;
}

const b64 = (buf: Buffer) => buf.toString("base64url");

function sign(body: string, secret: string): string {
  return b64(createHmac("sha256", secret).update(body).digest());
}

export function encodeSession(data: SessionData, secret: string): string {
  if (!secret) throw new Error("SESSION_SECRET is not set");
  const body = b64(Buffer.from(JSON.stringify(data)));
  return `${body}.${sign(body, secret)}`;
}

export function decodeSession(value: string | undefined | null, secret: string, nowSec = Math.floor(Date.now() / 1000)): SessionData | null {
  if (!value || !secret) return null;
  const [body, sig] = value.split(".");
  if (!body || !sig) return null;
  const expected = Buffer.from(sign(body, secret));
  const given = Buffer.from(sig);
  if (expected.length !== given.length || !timingSafeEqual(expected, given)) return null;
  try {
    const data = JSON.parse(Buffer.from(body, "base64url").toString("utf8")) as SessionData;
    if (typeof data.userId !== "string" || typeof data.exp !== "number" || data.exp <= nowSec) return null;
    return data;
  } catch {
    return null;
  }
}
