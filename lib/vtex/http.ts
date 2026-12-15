import "server-only";

import { appKeyHeaders, vtexConfig } from "./config";

// Minimal typed REST client for VTEX. Server-only. Errors never include headers,
// credentials or response bodies with personal data; only method, path and status.

export type VtexAuth =
  | { kind: "appKey" }
  | { kind: "user"; token: string }
  | { kind: "none" };

export type VtexBase = "commerce" | "payments" | "myvtex";

export class VtexHttpError extends Error {
  constructor(
    message: string,
    readonly status: number,
    readonly path: string,
    /** Parsed error body, for server-side mapping only. Never send it to the browser as is. */
    readonly body?: unknown,
  ) {
    super(message);
  }
}

export interface VtexRequest {
  base?: VtexBase;
  method?: "GET" | "POST" | "PUT" | "PATCH" | "DELETE";
  path: string;
  query?: Record<string, string | number | undefined>;
  body?: unknown;
  /** Send `body` as application/x-www-form-urlencoded. */
  form?: boolean;
  auth: VtexAuth;
  headers?: Record<string, string>;
  /** Raw Cookie header to forward (checkout cookies). */
  cookie?: string;
  timeoutMs?: number;
}

export interface VtexResponse<T> {
  data: T;
  setCookies: string[];
}

export function baseUrl(base: VtexBase = "commerce"): string {
  const { account, environment } = vtexConfig();
  if (base === "payments") return `https://${account}.vtexpayments.com.br`;
  if (base === "myvtex") return `https://${account}.myvtex.com`;
  return `https://${account}.${environment}.com.br`;
}

export async function vtexRequest<T>(req: VtexRequest): Promise<VtexResponse<T>> {
  const url = new URL(req.path, baseUrl(req.base));
  for (const [k, v] of Object.entries(req.query ?? {})) if (v !== undefined && v !== "") url.searchParams.set(k, String(v));

  const headers: Record<string, string> = { Accept: "application/json", ...req.headers };
  const cookies: string[] = [];
  if (req.cookie) cookies.push(req.cookie);
  if (req.auth.kind === "appKey") Object.assign(headers, appKeyHeaders());
  if (req.auth.kind === "user") {
    headers.VtexIdclientAutCookie = req.auth.token;
  }
  if (cookies.length) headers.Cookie = cookies.join("; ");

  let body: BodyInit | undefined;
  if (req.body !== undefined) {
    if (req.form) {
      headers["Content-Type"] = "application/x-www-form-urlencoded";
      body = new URLSearchParams(req.body as Record<string, string>).toString();
    } else {
      headers["Content-Type"] = "application/json";
      body = JSON.stringify(req.body);
    }
  }

  const method = req.method ?? "GET";
  const res = await fetch(url, {
    method,
    headers,
    body,
    cache: "no-store",
    signal: AbortSignal.timeout(req.timeoutMs ?? 15000),
  });
  const setCookies = res.headers.getSetCookie?.() ?? [];
  const text = await res.text();
  let parsed: unknown = undefined;
  if (text) {
    try {
      parsed = JSON.parse(text);
    } catch {
      parsed = text;
    }
  }
  if (!res.ok) {
    throw new VtexHttpError(`VTEX ${method} ${url.pathname} answered ${res.status}`, res.status, url.pathname, parsed);
  }
  return { data: parsed as T, setCookies };
}

export async function vtexGet<T>(path: string, auth: VtexAuth, query?: VtexRequest["query"], extra?: Partial<VtexRequest>): Promise<T> {
  return (await vtexRequest<T>({ path, auth, query, ...extra })).data;
}

/** name=value of a Set-Cookie header. */
export function parseSetCookie(header: string): { name: string; value: string } | null {
  const first = header.split(";")[0] ?? "";
  const idx = first.indexOf("=");
  if (idx <= 0) return null;
  return { name: first.slice(0, idx).trim(), value: first.slice(idx + 1).trim() };
}

/** Builds a Cookie header from Set-Cookie headers (later values win). */
export function cookieJar(setCookies: string[], previous = ""): string {
  const jar = new Map<string, string>();
  for (const part of previous.split(";")) {
    const i = part.indexOf("=");
    if (i > 0) jar.set(part.slice(0, i).trim(), part.slice(i + 1).trim());
  }
  for (const sc of setCookies) {
    const c = parseSetCookie(sc);
    if (c) jar.set(c.name, c.value);
  }
  return Array.from(jar, ([k, v]) => `${k}=${v}`).join("; ");
}
