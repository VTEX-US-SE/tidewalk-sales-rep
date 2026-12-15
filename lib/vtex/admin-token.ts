import "server-only";

import { appKeyHeaders } from "./config";
import { vtexRequest, type VtexAuth } from "./http";

// Admin-audience token for the app key, for APIs that authorize by user token only.
// The Quotes API answers 401 to app-key headers and derives the caller's role from a
// token: an Admin-audience token in the `VtexIdclientAutCookie` header is the Admin role.
// Doc: https://developers.vtex.com/docs/api-reference/vtex-id-api#post-/api/vtexid/apptoken/login
// ("Generate authentication token": the token carries the API key's permissions.)
// The token stays in server memory; it is never logged or sent to the browser.

interface AppTokenLogin {
  authStatus?: string;
  token?: string;
}

let current: { token: string; userId?: string; exp: number } | null = null;
let pending: Promise<{ token: string; userId?: string; exp: number }> | null = null;

function payload(token: string): { exp?: number; userId?: string } {
  try {
    return JSON.parse(Buffer.from(token.split(".")[1] ?? "", "base64url").toString("utf8"));
  } catch {
    return {};
  }
}

async function login() {
  const keys = appKeyHeaders();
  const res = await vtexRequest<AppTokenLogin>({
    method: "POST",
    path: "/api/vtexid/apptoken/login",
    body: { appkey: keys["X-VTEX-API-AppKey"], apptoken: keys["X-VTEX-API-AppToken"] },
    auth: { kind: "none" },
  });
  const token = res.data?.token;
  if (!token || res.data?.authStatus?.toLowerCase() !== "success") throw new Error("VTEX ID did not issue an app token");
  const p = payload(token);
  // Without exp in the token, keep it one hour.
  const exp = typeof p.exp === "number" ? p.exp * 1000 : Date.now() + 3_600_000;
  return { token, userId: typeof p.userId === "string" ? p.userId : undefined, exp };
}

/** The app key's admin token, renewed 10 minutes before it expires. */
export async function adminToken(): Promise<{ token: string; userId?: string }> {
  if (current && current.exp - Date.now() > 600_000) return current;
  pending ??= login().finally(() => {
    pending = null;
  });
  current = await pending;
  return current;
}

export async function adminAuth(): Promise<VtexAuth> {
  return { kind: "user", token: (await adminToken()).token };
}
