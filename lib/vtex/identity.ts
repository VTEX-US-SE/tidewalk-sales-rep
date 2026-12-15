import "server-only";

import { vtexConfig } from "./config";
import { parseSetCookie, vtexRequest, VtexHttpError } from "./http";

// Sign-in for Buyer Portal users (reps log in with a username, not an email).
// Authenticator flow, as in the VTEX "Login for B2B stores" guide and the Headless
// HTTP collection: POST authentication/start (sets `_vss`), then
// POST authentication/classic/validate with that cookie, which returns the
// store auth cookie VtexIdclientAutCookie_{account}.
// VTEX ID classic (email + password) is the fallback for email logins.

export type LoginFailure = "INVALID_CREDENTIALS" | "BLOCKED" | "UNAVAILABLE";
export type LoginResult =
  | { ok: true; token: string; expiresInSeconds: number | null }
  | { ok: false; reason: LoginFailure };

interface ValidateResponse {
  authStatus?: string;
  authCookie?: { Name?: string; Value?: string } | null;
  accountAuthCookie?: { Name?: string; Value?: string } | null;
  expiresIn?: number;
}

const storeCookieName = () => `VtexIdclientAutCookie_${vtexConfig().account}`;

function tokenFrom(setCookies: string[], body: ValidateResponse | undefined): string | null {
  const name = storeCookieName();
  for (const sc of setCookies) {
    const c = parseSetCookie(sc);
    if (c?.name === name && c.value) return c.value;
  }
  if (body?.accountAuthCookie?.Name === name && body.accountAuthCookie.Value) return body.accountAuthCookie.Value;
  if (body?.authCookie?.Value) return body.authCookie.Value;
  return null;
}

function failureFrom(body: ValidateResponse | undefined): LoginFailure {
  return (body?.authStatus ?? "").toLowerCase().includes("block") ? "BLOCKED" : "INVALID_CREDENTIALS";
}

async function loginWithAuthenticator(login: string, password: string): Promise<LoginResult | null> {
  const { account } = vtexConfig();
  let vss: string | null = null;
  try {
    const start = await vtexRequest<unknown>({
      method: "POST",
      path: "/api/authenticator/pub/authentication/start",
      query: { an: account },
      form: true,
      body: { accountName: account, scope: account, user: login },
      auth: { kind: "none" },
    });
    for (const sc of start.setCookies) {
      const c = parseSetCookie(sc);
      if (c?.name === "_vss") vss = c.value;
    }
  } catch (err) {
    if (err instanceof VtexHttpError && (err.status === 404 || err.status === 405)) return null;
    if (err instanceof VtexHttpError && err.status < 500) return { ok: false, reason: "INVALID_CREDENTIALS" };
    return { ok: false, reason: "UNAVAILABLE" };
  }
  if (!vss) return null;

  try {
    const res = await vtexRequest<ValidateResponse>({
      method: "POST",
      path: "/api/authenticator/pub/authentication/classic/validate",
      query: { an: account },
      form: true,
      body: { login, password },
      cookie: `_vss=${vss}`,
      auth: { kind: "none" },
    });
    const token = tokenFrom(res.setCookies, res.data);
    if (!token) return { ok: false, reason: failureFrom(res.data) };
    return { ok: true, token, expiresInSeconds: res.data?.expiresIn ?? null };
  } catch (err) {
    if (err instanceof VtexHttpError && err.status < 500) return { ok: false, reason: failureFrom(err.body as ValidateResponse) };
    return { ok: false, reason: "UNAVAILABLE" };
  }
}

async function loginWithVtexId(email: string, password: string): Promise<LoginResult> {
  const { account, locale } = vtexConfig();
  try {
    const start = await vtexRequest<{ authenticationToken?: string }>({
      path: "/api/vtexid/pub/authentication/start",
      query: { scope: account, locale },
      auth: { kind: "none" },
    });
    const authenticationToken = start.data?.authenticationToken;
    if (!authenticationToken) return { ok: false, reason: "UNAVAILABLE" };
    const res = await vtexRequest<ValidateResponse>({
      method: "POST",
      path: "/api/vtexid/pub/authentication/classic/validate",
      form: true,
      body: { email, password, authenticationToken },
      auth: { kind: "none" },
    });
    const token = tokenFrom(res.setCookies, res.data);
    if (!token || res.data?.authStatus?.toLowerCase() !== "success") return { ok: false, reason: failureFrom(res.data) };
    return { ok: true, token, expiresInSeconds: res.data?.expiresIn ?? null };
  } catch (err) {
    if (err instanceof VtexHttpError && err.status < 500) return { ok: false, reason: "INVALID_CREDENTIALS" };
    return { ok: false, reason: "UNAVAILABLE" };
  }
}

export async function login(loginOrEmail: string, password: string): Promise<LoginResult> {
  const viaAuthenticator = await loginWithAuthenticator(loginOrEmail, password);
  if (viaAuthenticator) return viaAuthenticator;
  if (!loginOrEmail.includes("@")) return { ok: false, reason: "INVALID_CREDENTIALS" };
  return loginWithVtexId(loginOrEmail, password);
}

/** The user behind a VTEX ID token, or null when the token is invalid or expired. */
export async function authenticatedUser(token: string): Promise<{ userId: string; user: string } | null> {
  try {
    const res = await vtexRequest<{ userId?: string; user?: string } | null>({
      path: "/api/vtexid/pub/authenticated/user",
      cookie: `${storeCookieName()}=${token}`,
      auth: { kind: "none" },
    });
    return res.data?.userId ? { userId: res.data.userId, user: res.data.user ?? "" } : null;
  } catch {
    return null;
  }
}

/** Invalidates the token on VTEX ID (best effort). */
export async function logout(token: string): Promise<void> {
  const { account } = vtexConfig();
  try {
    await vtexRequest({
      path: "/api/vtexid/pub/authentication/logout",
      query: { scope: account },
      headers: { Accept: "text/plain" },
      cookie: `${storeCookieName()}=${token}`,
      auth: { kind: "none" },
    });
  } catch {
    // The local cookie is cleared anyway.
  }
}
