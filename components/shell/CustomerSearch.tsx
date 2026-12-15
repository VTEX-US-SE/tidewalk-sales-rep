"use client";

import { useRouter } from "next/navigation";
import { useEffect, useState } from "react";

import { SearchIcon } from "@/components/kit/icons";
import { Card, EmptyState, Pill, Skeleton, btn } from "@/components/kit/ui";
import type { Customer } from "@/lib/contract";

import { apiFetch, setActingAs } from "./client-api";

type State =
  | { status: "loading" }
  | { status: "error"; message: string }
  | { status: "ok"; customers: Customer[] };

export function CustomerSearch() {
  const router = useRouter();
  const [q, setQ] = useState("");
  const [query, setQuery] = useState("");
  const [reload, setReload] = useState(0);
  const [state, setState] = useState<State>({ status: "loading" });
  const [picking, setPicking] = useState<string | null>(null);
  const [pickError, setPickError] = useState<string | null>(null);

  // Debounce typing into the query that drives the fetch.
  useEffect(() => {
    const t = setTimeout(() => setQuery(q.trim()), 250);
    return () => clearTimeout(t);
  }, [q]);

  useEffect(() => {
    let alive = true;
    const params = query ? `?q=${encodeURIComponent(query)}` : "";
    apiFetch<{ customers: Customer[] }>(`/api/customers${params}`).then((r) => {
      if (!alive) return;
      if (r.ok) setState({ status: "ok", customers: r.data.customers ?? [] });
      else if (r.code === "unauthenticated" || r.status === 401) router.replace("/login");
      else setState({ status: "error", message: r.message });
    });
    return () => {
      alive = false;
    };
  }, [query, reload, router]);

  async function orderFor(c: Customer) {
    setPicking(c.contractId);
    setPickError(null);
    const r = await setActingAs(c.contractId);
    if (!r.ok) {
      setPicking(null);
      setPickError(`Couldn't select ${c.corporateName}: ${r.message}`);
      return;
    }
    router.refresh();
    router.push("/catalog");
  }

  return (
    <div>
      <form role="search" onSubmit={(e) => e.preventDefault()} className="relative mb-5 max-w-xl">
        <label htmlFor="customer-q" className="sr-only">
          Search customers
        </label>
        <input
          id="customer-q"
          type="search"
          value={q}
          onChange={(e) => {
            setQ(e.target.value);
            setState({ status: "loading" });
          }}
          placeholder="Search by name, city or EIN"
          autoComplete="off"
          className="h-12 w-full rounded-full border border-line bg-white pl-11 pr-4 text-base text-ink placeholder:text-subtle focus:border-brand focus:outline-none focus:ring-2 focus:ring-brand/20 sm:text-sm"
        />
        <SearchIcon size={18} className="pointer-events-none absolute left-4 top-1/2 -translate-y-1/2 text-muted" />
      </form>

      {pickError && (
        <p role="alert" className="mb-4 rounded-lg border border-danger/30 bg-danger-bg px-3 py-2.5 text-sm text-danger">
          {pickError}
        </p>
      )}

      <div aria-live="polite" aria-busy={state.status === "loading"}>
        {state.status === "loading" && (
          <ul className="grid gap-4 md:grid-cols-2 xl:grid-cols-3" aria-label="Loading customers">
            {Array.from({ length: 6 }, (_, i) => (
              <li key={i}>
                <Card className="p-5">
                  <Skeleton className="mb-3 h-5 w-3/4" />
                  <Skeleton className="mb-2 h-4 w-24" />
                  <Skeleton className="mb-5 h-4 w-32" />
                  <Skeleton className="h-11 w-full" />
                </Card>
              </li>
            ))}
          </ul>
        )}

        {state.status === "error" && (
          <EmptyState
            title="Couldn't load customers"
            action={
              <button type="button" className={`${btn.secondary} min-h-11`} onClick={() => {
                  setState({ status: "loading" });
                  setReload((n) => n + 1);
                }}>
                Try again
              </button>
            }
          >
            {state.message}
          </EmptyState>
        )}

        {state.status === "ok" && state.customers.length === 0 && (
          <EmptyState title={query ? `No customers match “${query}”` : "No customers yet"}>
            {query ? "Try another name, city or EIN." : "No customer contracts are assigned to your sales team."}
          </EmptyState>
        )}

        {state.status === "ok" && state.customers.length > 0 && (
          <>
            <p className="mb-3 text-sm text-muted">
              {state.customers.length} {state.customers.length === 1 ? "customer" : "customers"}
            </p>
            <ul className="grid gap-4 md:grid-cols-2 xl:grid-cols-3">
              {state.customers.map((c) => {
                const place = [c.city, c.state].filter(Boolean).join(", ");
                const busy = picking === c.contractId;
                return (
                  <li key={c.contractId}>
                    <Card className="flex h-full flex-col p-5">
                      <h2 className="font-display text-lg font-medium leading-snug text-ink">{c.corporateName}</h2>
                      <div className="mt-2 flex flex-wrap items-center gap-2 text-sm text-muted">
                        {c.customerClass && <Pill tone="brand">{c.customerClass}</Pill>}
                        {place && <span>{place}</span>}
                      </div>
                      <div className="mt-auto pt-5">
                      <button
                        type="button"
                        onClick={() => orderFor(c)}
                        disabled={picking !== null}
                        aria-label={`Order for ${c.corporateName}`}
                        className={`${btn.primary} min-h-11 w-full`}
                      >
                        {busy ? "Selecting…" : "Order for this customer"}
                      </button>
                      </div>
                    </Card>
                  </li>
                );
              })}
            </ul>
          </>
        )}
      </div>
    </div>
  );
}
