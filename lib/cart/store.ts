// Client cart: one CartLine[] per customer contract, in localStorage under "tw-rep-cart:<contractId>".
// Stable API (the order pages import it): useCart(contractId), readCart(contractId).

import { useCallback, useSyncExternalStore } from "react";

import type { CartLine } from "@/lib/contract";

const PREFIX = "tw-rep-cart:";
const LOCAL_EVENT = "tw-rep-cart";
const EMPTY: CartLine[] = [];

const cartKey = (contractId: string) => `${PREFIX}${contractId}`;

// Snapshot cache per key: a new array only when the stored string changes (useSyncExternalStore needs this).
const cache = new Map<string, { raw: string | null; lines: CartLine[] }>();

function isLine(x: unknown): x is CartLine {
  if (!x || typeof x !== "object") return false;
  const l = x as Record<string, unknown>;
  return typeof l.skuId === "string" && typeof l.productId === "string" && typeof l.quantity === "number" && l.quantity > 0;
}

function parse(raw: string | null): CartLine[] {
  if (!raw) return EMPTY;
  try {
    const data: unknown = JSON.parse(raw);
    return Array.isArray(data) ? data.filter(isLine) : EMPTY;
  } catch {
    return EMPTY;
  }
}

/** The cart for a contract, read straight from localStorage. Empty on the server or when missing. */
export function readCart(contractId: string | null | undefined): CartLine[] {
  if (!contractId || typeof window === "undefined") return EMPTY;
  const key = cartKey(contractId);
  let raw: string | null = null;
  try {
    raw = window.localStorage.getItem(key);
  } catch {
    return EMPTY;
  }
  const hit = cache.get(key);
  if (hit && hit.raw === raw) return hit.lines;
  const lines = parse(raw);
  cache.set(key, { raw, lines });
  return lines;
}

function writeCart(contractId: string, lines: CartLine[]) {
  const key = cartKey(contractId);
  try {
    if (lines.length) window.localStorage.setItem(key, JSON.stringify(lines));
    else window.localStorage.removeItem(key);
  } catch {
    // Storage full or blocked: keep the in-memory state consistent with what is stored.
  }
  // The storage event only reaches other tabs; this one tells the current tab.
  window.dispatchEvent(new CustomEvent(LOCAL_EVENT, { detail: key }));
}

function subscribe(onChange: () => void) {
  const onStorage = (e: StorageEvent) => {
    if (e.key === null || e.key.startsWith(PREFIX)) onChange();
  };
  window.addEventListener("storage", onStorage);
  window.addEventListener(LOCAL_EVENT, onChange);
  return () => {
    window.removeEventListener("storage", onStorage);
    window.removeEventListener(LOCAL_EVENT, onChange);
  };
}

const serverSnapshot = () => EMPTY;

export interface CartApi {
  lines: CartLine[];
  /** Total units (sum of quantities). */
  count: number;
  /** Adds the line, merging the quantity into an existing line with the same skuId. */
  add: (line: CartLine) => void;
  /** Sets a line's quantity; 0 or less removes it. */
  setQuantity: (skuId: string, qty: number) => void;
  remove: (skuId: string) => void;
  clear: () => void;
}

/** The acting customer's cart. With no contractId it is empty and every write is a no-op. */
export function useCart(contractId: string | null | undefined): CartApi {
  const lines = useSyncExternalStore(
    subscribe,
    () => readCart(contractId),
    serverSnapshot,
  );

  const update = useCallback(
    (fn: (current: CartLine[]) => CartLine[]) => {
      if (!contractId) return;
      writeCart(contractId, fn(readCart(contractId)));
    },
    [contractId],
  );

  const add = useCallback(
    (line: CartLine) => {
      const qty = Math.floor(line.quantity);
      if (!(qty > 0)) return;
      update((cur) => {
        const found = cur.find((l) => l.skuId === line.skuId);
        if (!found) return [...cur, { ...line, quantity: qty }];
        return cur.map((l) => (l.skuId === line.skuId ? { ...l, ...line, quantity: l.quantity + qty } : l));
      });
    },
    [update],
  );

  const setQuantity = useCallback(
    (skuId: string, qty: number) => {
      const n = Math.floor(qty);
      update((cur) => (n > 0 ? cur.map((l) => (l.skuId === skuId ? { ...l, quantity: n } : l)) : cur.filter((l) => l.skuId !== skuId)));
    },
    [update],
  );

  const remove = useCallback((skuId: string) => update((cur) => cur.filter((l) => l.skuId !== skuId)), [update]);
  const clear = useCallback(() => update(() => []), [update]);

  const count = lines.reduce((n, l) => n + l.quantity, 0);
  return { lines, count, add, setQuantity, remove, clear };
}
