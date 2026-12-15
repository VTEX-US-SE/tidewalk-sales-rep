import Link from "next/link";

import type { ProductSummary } from "@/lib/contract";

import { formatMoney } from "./api";
import { ColorDots } from "./ColorDots";

/** Catalog tile, adapted from the B2B store's ProductTile. */
export function ProductCard({ p }: { p: ProductSummary }) {
  const href = `/products/${encodeURIComponent(p.slug)}`;
  const image = p.image ?? p.images[0];
  return (
    <article className="group flex flex-col overflow-hidden rounded-card border border-line bg-white">
      <Link href={href} className="relative block aspect-square bg-[#f4f1ea]" tabIndex={-1} aria-hidden="true">
        {image && (
          // eslint-disable-next-line @next/next/no-img-element -- VTEX file manager resizes; next/image has no loader here
          <img src={image} alt="" loading="lazy" className="absolute inset-0 h-full w-full object-contain p-4 transition-opacity group-hover:opacity-80" />
        )}
      </Link>
      <div className="flex flex-1 flex-col gap-3 p-4">
        <Link href={href} className="line-clamp-2 min-h-[2.75rem] font-display text-[15px] font-medium leading-snug text-ink hover:text-brand">
          {p.name}
        </Link>
        <ColorDots colors={p.colors} />
        <div className="mt-auto flex items-baseline gap-2">
          {p.priceFrom !== undefined ? (
            <>
              <span className="text-xs text-muted">from</span>
              <span className="text-lg font-semibold text-ink">{formatMoney(p.priceFrom)}</span>
              {p.listPriceFrom !== undefined && p.listPriceFrom > p.priceFrom && (
                <span className="text-sm text-subtle line-through">{formatMoney(p.listPriceFrom)}</span>
              )}
            </>
          ) : null}
        </div>
      </div>
    </article>
  );
}

export function ProductCardSkeleton() {
  return (
    <div className="flex flex-col overflow-hidden rounded-card border border-line bg-white" aria-hidden="true">
      <div className="aspect-square animate-pulse bg-line/60" />
      <div className="space-y-3 p-4">
        <div className="h-4 w-4/5 animate-pulse rounded bg-line/70" />
        <div className="h-4 w-1/2 animate-pulse rounded bg-line/70" />
        <div className="h-5 w-1/3 animate-pulse rounded bg-line/70" />
      </div>
    </div>
  );
}
