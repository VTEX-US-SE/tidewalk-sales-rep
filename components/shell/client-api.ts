import type { ApiError, Customer } from "@/lib/contract";

/** Event fired on window when the acting customer changes; the shell banner listens to it. */
export const ACTING_AS_EVENT = "tw:acting-as";

export type ClientResult<T> = { ok: true; data: T } | { ok: false; status: number; code?: ApiError["code"]; message: string };

/** fetch an /api route from the browser; tolerant of missing routes (HTML 404) and network errors. */
export async function apiFetch<T>(path: string, init?: RequestInit): Promise<ClientResult<T>> {
  try {
    const res = await fetch(path, {
      ...init,
      headers: { ...(init?.body ? { "content-type": "application/json" } : {}), ...init?.headers },
      cache: "no-store",
    });
    const isJson = (res.headers.get("content-type") ?? "").includes("application/json");
    const body = isJson ? ((await res.json().catch(() => null)) as (T & Partial<ApiError>) | null) : null;
    if (!res.ok || !body || (typeof body === "object" && "code" in body && body.code)) {
      return {
        ok: false,
        status: res.status,
        code: body?.code,
        message: body?.error ?? (res.status === 404 ? "This service isn't available yet." : `Request failed (HTTP ${res.status}).`),
      };
    }
    return { ok: true, data: body };
  } catch {
    return { ok: false, status: 0, message: "Can't reach the server. Check your connection and try again." };
  }
}

/** Set (or clear with null) the customer the rep orders for, and tell the shell. */
export async function setActingAs(contractId: string | null): Promise<ClientResult<{ customer: Customer | null }>> {
  const r = await apiFetch<{ customer: Customer | null }>("/api/acting-as", { method: "POST", body: JSON.stringify({ contractId }) });
  if (r.ok) window.dispatchEvent(new CustomEvent(ACTING_AS_EVENT, { detail: r.data.customer }));
  return r;
}
