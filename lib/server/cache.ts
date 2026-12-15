import "server-only";

// Tiny per-instance TTL cache for VTEX reads that change rarely (org units, contracts).
// Authorization still re-reads the rep's unit and scopes at most `ttlMs` later.

const store = new Map<string, { at: number; value: Promise<unknown> }>();

export function cached<T>(key: string, ttlMs: number, load: () => Promise<T>): Promise<T> {
  const hit = store.get(key);
  if (hit && Date.now() - hit.at < ttlMs) return hit.value as Promise<T>;
  const value = load();
  store.set(key, { at: Date.now(), value });
  value.catch(() => store.delete(key));
  return value;
}
