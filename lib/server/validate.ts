import { ApiFailure } from "./api";

// Input validation for lines sent by the browser.
export const MAX_LINES = 200;
export const MAX_QTY = 100_000;

export function parseLines(value: unknown): { skuId: string; quantity: number }[] {
  if (!Array.isArray(value) || value.length === 0) throw new ApiFailure("forbidden", "lines must be a non-empty array", 400);
  if (value.length > MAX_LINES) throw new ApiFailure("forbidden", `At most ${MAX_LINES} lines per request`, 400);
  const merged = new Map<string, number>();
  for (const raw of value) {
    const l = raw as { skuId?: unknown; quantity?: unknown };
    const skuId = typeof l?.skuId === "string" ? l.skuId : typeof l?.skuId === "number" ? String(l.skuId) : "";
    const q = l?.quantity;
    if (!/^\d{1,18}$/.test(skuId)) throw new ApiFailure("forbidden", "Invalid skuId", 400);
    if (typeof q !== "number" || !Number.isInteger(q) || q < 1 || q > MAX_QTY) throw new ApiFailure("forbidden", "Invalid quantity", 400);
    merged.set(skuId, (merged.get(skuId) ?? 0) + q);
  }
  return [...merged].map(([skuId, quantity]) => ({ skuId, quantity }));
}
