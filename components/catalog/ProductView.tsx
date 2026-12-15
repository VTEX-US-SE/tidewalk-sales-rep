"use client";

import { useParams } from "next/navigation";
import { useEffect, useMemo, useState } from "react";

import { Breadcrumb, Skeleton } from "@/components/kit/ui";
import type { Customer, ProductDetail } from "@/lib/contract";

import { apiFetch, ApiRequestError, formatMoney, isAbort } from "./api";
import { ColorDots } from "./ColorDots";
import { Gallery } from "./Gallery";
import { ApiErrorState, PickCustomer } from "./Gate";
import { OrderGrid } from "./OrderGrid";
import { sanitizeHtml } from "./sanitize";
import { useActingCustomer } from "./useActingCustomer";

type Loaded = { key: string; product?: ProductDetail; error?: ApiRequestError };

export function ProductView() {
  const params = useParams<{ slug: string }>();
  const slug = decodeURIComponent(params.slug ?? "");
  const acting = useActingCustomer();
  const customer = acting.status === "ready" ? acting.customer : null;
  const [nonce, setNonce] = useState(0);
  const [loaded, setLoaded] = useState<Loaded | null>(null);
  const key = `${slug}\u0000${nonce}`;

  useEffect(() => {
    if (!customer || !slug) return;
    const ctrl = new AbortController();
    apiFetch<{ product: ProductDetail }>(`/api/products/${encodeURIComponent(slug)}`, { signal: ctrl.signal })
      .then(({ product }) => setLoaded({ key, product }))
      .catch((err: unknown) => {
        if (isAbort(err)) return;
        setLoaded({ key, error: err instanceof ApiRequestError ? err : new ApiRequestError("Something went wrong.", "unknown", 0) });
      });
    return () => ctrl.abort();
  }, [customer, slug, key]);

  return (
    <div className="container-store pb-24">
      {acting.status === "error" ? (
        <div className="pt-8">
          <ApiErrorState error={acting.error} onRetry={() => window.location.reload()} />
        </div>
      ) : acting.status === "ready" && !customer ? (
        <div className="pt-8">
          <PickCustomer />
        </div>
      ) : !loaded || loaded.key !== key || !customer ? (
        <ProductSkeleton />
      ) : loaded.error ? (
        <div className="pt-8">
          {loaded.error.code === "not_found" ? (
            <ApiErrorState error={new ApiRequestError("This product isn't in the customer's catalog.", "not_found", 404)} />
          ) : (
            <ApiErrorState error={loaded.error} onRetry={() => setNonce((n) => n + 1)} />
          )}
        </div>
      ) : loaded.product ? (
        <Product product={loaded.product} customer={customer} />
      ) : null}
    </div>
  );
}

function Product({ product, customer }: { product: ProductDetail; customer: Customer }) {
  const description = useMemo(() => sanitizeHtml(product.description), [product.description]);
  const images = product.images.length ? product.images : product.image ? [product.image] : [];
  const sizes = useMemo(() => [...new Set(product.skus.map((s) => s.size))], [product.skus]);
  return (
    <>
      <Breadcrumb items={[{ label: "Catalog", href: "/catalog" }, { label: product.name }]} />
      <div className="grid gap-8 md:grid-cols-2 lg:gap-12">
        <Gallery images={images} name={product.name} />
        <div>
          <p className="eyebrow mb-2 text-brand-hover">Ordering for {customer.corporateName}</p>
          <h1 className="font-display text-3xl font-medium leading-tight text-ink">{product.name}</h1>
          {product.priceFrom !== undefined && (
            <p className="mt-3 flex items-baseline gap-2">
              <span className="text-sm text-muted">from</span>
              <span className="text-2xl font-semibold text-ink">{formatMoney(product.priceFrom)}</span>
              {product.listPriceFrom !== undefined && product.listPriceFrom > product.priceFrom && (
                <span className="text-sm text-subtle line-through">{formatMoney(product.listPriceFrom)}</span>
              )}
              <span className="text-xs text-muted">per unit</span>
            </p>
          )}
          <dl className="mt-5 grid grid-cols-[auto_1fr] gap-x-6 gap-y-2 border-y border-line py-4 text-sm">
            {product.casePack && (
              <>
                <dt className="text-muted">Case pack</dt>
                <dd className="font-medium text-ink">{product.casePack}</dd>
              </>
            )}
            <dt className="text-muted">Colors</dt>
            <dd>
              <ColorDots colors={product.colors} max={12} />
            </dd>
            {sizes.length > 0 && (
              <>
                <dt className="text-muted">US sizes</dt>
                <dd className="text-ink">{[...sizes].sort((a, b) => parseFloat(a) - parseFloat(b) || a.localeCompare(b)).join(", ")}</dd>
              </>
            )}
          </dl>
          {description && (
            <div
              className="mt-5 space-y-3 text-sm leading-relaxed text-body [&_a]:text-brand [&_a]:underline [&_li]:ml-5 [&_ul]:list-disc"
              dangerouslySetInnerHTML={{ __html: description }}
            />
          )}
        </div>
      </div>
      <OrderGrid product={product} customer={customer} />
    </>
  );
}

function ProductSkeleton() {
  return (
    <div aria-busy="true" aria-label="Loading product">
      <Skeleton className="my-5 h-4 w-48" />
      <div className="grid gap-8 md:grid-cols-2 lg:gap-12">
        <Skeleton className="aspect-square w-full" />
        <div className="space-y-4">
          <Skeleton className="h-4 w-40" />
          <Skeleton className="h-9 w-3/4" />
          <Skeleton className="h-7 w-32" />
          <Skeleton className="h-24 w-full" />
          <Skeleton className="h-20 w-full" />
        </div>
      </div>
      <Skeleton className="mt-10 h-64 w-full" />
    </div>
  );
}
