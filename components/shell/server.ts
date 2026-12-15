import "server-only";

import { cookies, headers } from "next/headers";
import { cache } from "react";

import type { ApiError, Customer, Rep } from "@/lib/contract";

export type ApiResult<T> =
  | { status: "ok"; data: T }
  | { status: "unauthenticated" }
  | { status: "unavailable"; message: string };

/** Absolute URL of this app's own route handlers, from the incoming request. */
async function origin(): Promise<string> {
  const h = await headers();
  const host = h.get("x-forwarded-host") ?? h.get("host") ?? "localhost:3000";
  const proto = h.get("x-forwarded-proto") ?? (host.startsWith("localhost") || host.startsWith("127.") ? "http" : "https");
  return `${proto}://${host}`;
}

/** GET an /api route server-side, forwarding the rep's session cookie. Never throws. */
export async function apiGet<T>(path: string): Promise<ApiResult<T>> {
  // Request APIs stay outside the try: during prerender they must suspend, not be caught.
  const cookie = (await cookies()).toString();
  const base = await origin();
  try {
    const res = await fetch(`${base}${path}`, { headers: cookie ? { cookie } : {}, cache: "no-store" });
    const isJson = (res.headers.get("content-type") ?? "").includes("application/json");
    const body = isJson ? ((await res.json()) as T | ApiError) : null;
    if (res.status === 401 || (body && typeof body === "object" && "code" in body && body.code === "unauthenticated")) {
      return { status: "unauthenticated" };
    }
    if (!res.ok || !body) {
      const msg = body && typeof body === "object" && "error" in body ? body.error : `HTTP ${res.status}`;
      return { status: "unavailable", message: msg };
    }
    return { status: "ok", data: body as T };
  } catch (e) {
    return { status: "unavailable", message: e instanceof Error ? e.message : "Network error" };
  }
}

/** The signed-in rep (deduped per request). */
export const getMe = cache(async (): Promise<ApiResult<Rep>> => {
  const r = await apiGet<{ rep: Rep }>("/api/me");
  return r.status === "ok" ? { status: "ok", data: r.data.rep } : r;
});

/** The customer the rep is ordering for, or null (deduped per request). */
export const getActingAs = cache(async (): Promise<Customer | null> => {
  const r = await apiGet<{ customer: Customer | null }>("/api/acting-as");
  return r.status === "ok" ? r.data.customer : null;
});
