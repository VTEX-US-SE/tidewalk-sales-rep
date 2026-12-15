import type { ApiError, Customer } from "@/lib/contract";

/** A failed /api call, carrying the contract's error code when the server sent one. */
export class ApiRequestError extends Error {
  constructor(
    message: string,
    readonly code: ApiError["code"] | "network" | "unknown",
    readonly status: number,
  ) {
    super(message);
  }
}

/** fetch an /api route and return its JSON, or throw ApiRequestError. */
export async function apiFetch<T>(url: string, init?: RequestInit): Promise<T> {
  let res: Response;
  try {
    res = await fetch(url, { cache: "no-store", ...init, headers: { "content-type": "application/json", ...init?.headers } });
  } catch (err) {
    if (err instanceof DOMException && err.name === "AbortError") throw err;
    throw new ApiRequestError("Could not reach the server.", "network", 0);
  }
  let body: unknown = null;
  try {
    body = await res.json();
  } catch {
    // Not JSON (e.g. the route is missing and Next served an HTML 404).
  }
  const e = body as Partial<ApiError> | null;
  if (!res.ok || (e && typeof e.error === "string" && typeof e.code === "string")) {
    const code = e?.code ?? (res.status === 401 ? "unauthenticated" : res.status === 403 ? "forbidden" : res.status === 404 ? "not_found" : "unknown");
    throw new ApiRequestError(e?.error ?? `Request failed (${res.status}).`, code, res.status);
  }
  return body as T;
}

export const isAbort = (err: unknown) => err instanceof DOMException && err.name === "AbortError";

/** GET /api/acting-as. */
export async function fetchActingCustomer(signal?: AbortSignal): Promise<Customer | null> {
  const { customer } = await apiFetch<{ customer: Customer | null }>("/api/acting-as", { signal });
  return customer ?? null;
}

const usd = new Intl.NumberFormat("en-US", { style: "currency", currency: "USD" });
export const formatMoney = (n: number) => usd.format(n);
