"use client";

import { useEffect, useState } from "react";

import { SearchIcon } from "@/components/kit/icons";
import { btn, EmptyState, PageHeader } from "@/components/kit/ui";
import type { Customer, ProductSummary } from "@/lib/contract";

import { apiFetch, ApiRequestError, isAbort } from "./api";
import { ApiErrorState, PickCustomer } from "./Gate";
import { ProductCard, ProductCardSkeleton } from "./ProductCard";
import { useActingCustomer } from "./useActingCustomer";

interface Search {
  term: string;
  page: number;
  nonce: number;
}

interface Result {
  key: string;
  term: string;
  products: ProductSummary[];
  total: number;
  /** The last page came back empty or hit the server's page cap. */
  done?: boolean;
  error?: ApiRequestError;
}

/** Search pages can repeat items; keep the first of each product. */
function appendUnique(prev: ProductSummary[], next: ProductSummary[]) {
  const seen = new Set(prev.map((p) => p.productId));
  return [...prev, ...next.filter((p) => !seen.has(p.productId) && seen.add(p.productId))];
}

const keyOf = (s: Search) => `${s.term}\u0000${s.page}\u0000${s.nonce}`;

function Grid({ children }: { children: React.ReactNode }) {
  return <div className="grid grid-cols-2 gap-3 sm:gap-4 md:grid-cols-3 lg:grid-cols-4">{children}</div>;
}

function Skeletons({ n }: { n: number }) {
  return (
    <>
      {Array.from({ length: n }, (_, i) => (
        <ProductCardSkeleton key={i} />
      ))}
    </>
  );
}

export function CatalogView() {
  const acting = useActingCustomer();
  return (
    <div className="container-store py-6 md:py-8">
      {acting.status === "loading" && (
        <>
          <div className="mb-6 h-9 w-56 animate-pulse rounded bg-line/70" />
          <Grid>
            <Skeletons n={8} />
          </Grid>
        </>
      )}
      {acting.status === "error" && <ApiErrorState error={acting.error} onRetry={() => window.location.reload()} />}
      {acting.status === "ready" && (acting.customer ? <Catalog customer={acting.customer} /> : <PickCustomer />)}
    </div>
  );
}

function Catalog({ customer }: { customer: Customer }) {
  const [query, setQuery] = useState("");
  const [search, setSearch] = useState<Search>({ term: "", page: 1, nonce: 0 });
  const [result, setResult] = useState<Result | null>(null);

  // Debounce the search box into the search term.
  useEffect(() => {
    const term = query.trim();
    const t = setTimeout(() => setSearch((s) => (s.term === term ? s : { term, page: 1, nonce: s.nonce })), 300);
    return () => clearTimeout(t);
  }, [query]);

  useEffect(() => {
    const ctrl = new AbortController();
    const key = keyOf(search);
    const params = new URLSearchParams({ q: search.term, page: String(search.page) });
    apiFetch<{ products: ProductSummary[]; total: number }>(`/api/products?${params}`, { signal: ctrl.signal })
      .then(({ products, total }) =>
        setResult((prev) => ({
          key,
          term: search.term,
          products: search.page > 1 && prev?.term === search.term ? appendUnique(prev.products, products ?? []) : (products ?? []),
          total: total ?? 0,
          done: !products?.length || search.page >= 50,
        })),
      )
      .catch((err: unknown) => {
        if (isAbort(err)) return;
        const error = err instanceof ApiRequestError ? err : new ApiRequestError("Something went wrong.", "unknown", 0);
        setResult((prev) => ({ key, term: search.term, products: prev?.term === search.term ? prev.products : [], total: prev?.total ?? 0, error }));
      });
    return () => ctrl.abort();
  }, [search]);

  const loading = !result || result.key !== keyOf(search);
  const sameTerm = result?.term === search.term;
  const products = sameTerm ? result.products : [];
  const total = sameTerm ? result.total : 0;
  const error = !loading ? result?.error : undefined;
  const hasMore = sameTerm && !result.done && products.length < total;

  const retry = () => setSearch((s) => ({ ...s, nonce: s.nonce + 1 }));
  const loadMore = () => setSearch((s) => ({ ...s, page: s.page + 1 }));

  return (
    <>
      <PageHeader eyebrow={`Ordering for ${customer.corporateName}`} title="Catalog" description="Prices and availability follow this customer's contract." />

      <form role="search" onSubmit={(e) => e.preventDefault()} className="mb-6">
        <label htmlFor="catalog-q" className="sr-only">
          Search products
        </label>
        <div className="flex h-12 items-center gap-2 rounded-lg border border-[#ccc] bg-white px-4 focus-within:border-brand">
          <SearchIcon size={18} className="text-muted" />
          <input
            id="catalog-q"
            type="search"
            value={query}
            onChange={(e) => setQuery(e.target.value)}
            placeholder="Search by name, style or color"
            autoComplete="off"
            className="h-full flex-1 bg-transparent text-[15px] text-ink placeholder:text-subtle focus:outline-none"
          />
        </div>
      </form>

      <div aria-live="polite" className="mb-3 min-h-5 text-sm text-muted">
        {!loading && !error && sameTerm && (
          <>
            {total} {total === 1 ? "product" : "products"}
            {search.term && <> for &ldquo;{search.term}&rdquo;</>}
          </>
        )}
      </div>

      {error && products.length === 0 ? (
        <ApiErrorState error={error} onRetry={retry} />
      ) : !loading && products.length === 0 ? (
        <EmptyState
          title={search.term ? "No products match" : "No products for this customer"}
          action={
            search.term ? (
              <button type="button" onClick={() => setQuery("")} className={btn.secondary}>
                Clear search
              </button>
            ) : undefined
          }
        >
          {search.term ? "Try a shorter name or another color." : "This contract's catalog is empty."}
        </EmptyState>
      ) : (
        <>
          <Grid>
            {products.map((p) => (
              <ProductCard key={p.productId} p={p} />
            ))}
            {loading && <Skeletons n={products.length ? 4 : 8} />}
          </Grid>
          {error && (
            <p role="alert" className="mt-4 text-sm text-danger">
              {error.message}{" "}
              <button type="button" onClick={retry} className={btn.ghost}>
                Try again
              </button>
            </p>
          )}
          {hasMore && !loading && !error && (
            <div className="mt-8 text-center">
              <button type="button" onClick={loadMore} className={btn.secondary}>
                Load more products
              </button>
            </div>
          )}
        </>
      )}
    </>
  );
}
