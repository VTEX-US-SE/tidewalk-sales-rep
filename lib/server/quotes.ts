import "server-only";

import type { Customer, QuoteDetail } from "../contract";
import { mapDetail } from "../domain/catalog";
import { authorizeQuote, QUOTE_ID, mapQuoteComments, mapQuoteLines, mapQuoteSummary, mapQuoteVersions, quoteActions, quoteCreatedByRep } from "../domain/quotes";
import { adminToken } from "../vtex/admin-token";
import { getQuote, listComments, listVersions, type VtexQuote } from "../vtex/quotes";
import { getProductById } from "../vtex/search";
import { ApiFailure } from "./api";

const MAX_PRODUCTS = 40;

/** The quote, only when it belongs to the acting contract; 404 otherwise (same answer for both). */
export async function loadOwnQuote(id: string, contractId: string): Promise<VtexQuote> {
  if (!QUOTE_ID.test(id)) throw new ApiFailure("not_found", "Quote not found", 404);
  const quote = await getQuote(id);
  if (!authorizeQuote(id, quote, contractId).ok || !quote) throw new ApiFailure("not_found", "Quote not found", 404);
  return quote;
}

/** Color, size and image per SKU from the catalog, in the customer's trade policy. */
async function skuInfo(quote: VtexQuote, customer: Customer) {
  const productIds = [...new Set((quote.negotiation?.items ?? []).map((i) => i.productId).filter((p): p is string => !!p))].slice(0, MAX_PRODUCTS);
  const products = await Promise.all(productIds.map((id) => getProductById(id, customer.tradePolicy).catch(() => null)));
  const info = new Map<string, { color: string; size: string; image?: string; name?: string }>();
  for (const p of products) {
    if (!p) continue;
    const detail = mapDetail(p);
    for (const s of detail.skus) info.set(s.skuId, { color: s.color, size: s.size, image: s.image ?? detail.image, name: detail.name });
  }
  return info;
}

export async function quoteDetail(quote: VtexQuote, customer: Customer): Promise<QuoteDetail> {
  const [info, comments, versions, app] = await Promise.all([
    skuInfo(quote, customer),
    listComments(quote.id).catch(() => []),
    listVersions(quote.id).catch(() => []),
    adminToken(),
  ]);
  const lines = mapQuoteLines(quote.negotiation?.items, info);
  const mapped = mapQuoteVersions(versions);
  return {
    ...mapQuoteSummary({
      ...quote,
      amount: quote.negotiation?.amount,
      totalQuantity: quote.negotiation?.totalQuantity ?? lines.reduce((n, l) => n + l.quantity, 0),
      latestVersionNumber: mapped[0]?.number,
    }),
    createdByRep: quoteCreatedByRep(quote.negotiation?.customData?.customApps),
    declineReason: quote.declineReason,
    lines,
    comments: mapQuoteComments(comments),
    versions: mapped,
    warnings: (quote.warnings ?? []).map((w) => w.code),
    actions: quoteActions({ status: quote.status, createdBy: quote.createdBy, itemCount: lines.length }, app.userId),
  };
}
