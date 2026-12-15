import type { Address, ApiError, Dc } from "@/lib/contract";

const usd = new Intl.NumberFormat("en-US", { style: "currency", currency: "USD" });

/** USD, US format: $1,234.56 */
export function formatUsd(value: number): string {
  return usd.format(value);
}

/** MM/DD/YYYY */
export function formatDate(iso: string): string {
  const d = new Date(iso);
  if (Number.isNaN(d.getTime())) return "—";
  return d.toLocaleDateString("en-US", { month: "2-digit", day: "2-digit", year: "numeric" });
}

export function formatAddress(a: Address): { line1: string; line2: string } {
  const line1 = [[a.street, a.number].filter(Boolean).join(" "), a.complement].filter(Boolean).join(", ");
  const line2 = `${a.city}, ${a.state} ${a.postalCode}`;
  return { line1, line2 };
}

export const DC_LABEL: Record<Dc, string> = {
  East: "East DC · NY",
  West: "West DC · CO",
  Unknown: "DC pending",
};

export class RequestError extends Error {
  constructor(
    message: string,
    public status: number,
    public code?: ApiError["code"],
  ) {
    super(message);
  }
}

/** fetch JSON from an /api route; throws RequestError with the server (VTEX) message. */
export async function api<T>(path: string, init?: { method?: "GET" | "POST"; body?: unknown; signal?: AbortSignal }): Promise<T> {
  let res: Response;
  try {
    res = await fetch(path, {
      method: init?.method ?? "GET",
      headers: init?.body !== undefined ? { "content-type": "application/json" } : undefined,
      body: init?.body !== undefined ? JSON.stringify(init.body) : undefined,
      signal: init?.signal,
      cache: "no-store",
    });
  } catch (err) {
    if (err instanceof DOMException && err.name === "AbortError") throw err;
    throw new RequestError("Network error. Check your connection and try again.", 0);
  }
  const data: unknown = await res.json().catch(() => null);
  if (!res.ok || (data && typeof data === "object" && "error" in data)) {
    const e = (data ?? {}) as Partial<ApiError>;
    const message = e.error || (res.status === 404 ? "This service isn't available yet." : `Request failed (${res.status}).`);
    throw new RequestError(message, res.status, e.code);
  }
  return data as T;
}
