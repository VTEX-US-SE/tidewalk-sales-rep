import "server-only";

import type { IsProduct } from "../domain/catalog";
import { vtexConfig } from "./config";
import { vtexGet, VtexHttpError } from "./http";

// Intelligent Search, public storefront route (no keys), scoped by trade policy with the
// `trade-policy/{sc}` facet. Doc: https://developers.vtex.com/docs/api-reference/intelligent-search-api
//   GET /api/io/_v/api/intelligent-search/product_search/trade-policy/{sc}?query=&page=&count=&locale=

const enc = encodeURIComponent;

export async function searchProducts(opts: { sc: string; query?: string; page?: number; count?: number }) {
  const { locale } = vtexConfig();
  const res = await vtexGet<{ products?: IsProduct[]; recordsFiltered?: number }>(
    `/api/io/_v/api/intelligent-search/product_search/trade-policy/${enc(opts.sc)}`,
    { kind: "none" },
    { query: opts.query || undefined, page: opts.page ?? 1, count: opts.count ?? 24, locale },
  );
  return { products: res?.products ?? [], total: res?.recordsFiltered ?? 0 };
}

/** One product by id, within the trade policy (null when not sold in it). */
export async function getProductById(productId: string, sc: string): Promise<IsProduct | null> {
  const { products } = await searchProducts({ sc, query: `product:${productId}`, count: 1 });
  return products.find((p) => p.productId === productId) ?? null;
}

/**
 * Product id for a URL slug (linkText). IS does not search by slug, so this uses the
 * Catalog API's public "Search for products" by linkText (`/{linkText}/p`).
 */
export async function productIdForSlug(slug: string, sc: string): Promise<string | null> {
  if (/^\d+$/.test(slug)) return slug;
  if (!/^[a-z0-9-]{1,200}$/i.test(slug)) return null;
  try {
    const res = await vtexGet<{ productId: string }[]>(`/api/catalog_system/pub/products/search/${enc(slug)}/p`, { kind: "none" }, { sc });
    return res?.[0]?.productId ?? null;
  } catch (err) {
    if (err instanceof VtexHttpError && err.status === 404) return null;
    throw err;
  }
}
