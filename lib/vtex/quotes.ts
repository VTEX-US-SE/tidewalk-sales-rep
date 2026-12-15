import "server-only";

import type { QuoteStatus } from "../contract";
import { adminAuth } from "./admin-token";
import { vtexRequest, VtexHttpError } from "./http";

// B2B Buyer Portal Quotes API. Doc: https://developers.vtex.com/docs/api-reference/quotes-api
// (OpenAPI: vtex/openapi-schemas "VTEX - Quotes API.json"). Client shape ported from the
// storefront BFF (tidewalk-b2b-store lib/vtex/clients/quotes.ts).
//
// Auth: the Admin role, via the app key's admin token (see admin-token.ts). An Admin must
// send `negotiation.customer`, which is how a rep's quote lands on the acting customer.
//
// SECURITY: any authenticated user can read any quote, and "List quotes" returns every quote
// of the account. Callers pass `customerId` from the rep's authorized acting contract and
// re-check `negotiation.customer.id` (lib/domain/quotes.ts).

export interface VtexQuoteCharge {
  value?: { amount?: number; currency?: string; basis?: { type?: string; unitPrice?: number } };
}

export interface VtexQuoteItem {
  id: string;
  name?: string;
  seller: string;
  quantity: number;
  productId?: string;
  charge?: VtexQuoteCharge;
}

export interface VtexQuote {
  id: string;
  status: QuoteStatus;
  origin?: string;
  label?: string;
  createdBy?: string;
  owner?: string;
  createdAt: string;
  lastUpdate?: string;
  expiresAt?: string;
  declineReason?: string;
  cartId?: string;
  warnings?: { code: string }[];
  negotiation?: {
    items?: VtexQuoteItem[];
    customer?: { id?: string };
    customData?: { customApps?: Record<string, string> };
    amount?: number;
    totalQuantity?: number;
  };
}

export interface VtexQuoteListItem {
  id: string;
  status: QuoteStatus;
  origin?: string;
  label?: string;
  createdBy?: string;
  createdAt: string;
  lastUpdate?: string;
  expiresAt?: string;
  latestVersionNumber?: number;
  customerId?: string;
  amount?: number;
  totalQuantity?: number;
}

export interface VtexQuoteComment {
  id: string;
  quoteId: string;
  authorId: string;
  authorType: "Customer" | "Admin";
  content: string;
  visibility: "Public" | "Internal";
  createdAt: string;
}

export interface VtexQuoteVersion {
  id: string;
  versionNumber: number;
  sealedAt: string;
  sealedBy?: string;
}

const enc = encodeURIComponent;
const BASE = "/api/quoting/quotes";

async function call<T>(path: string, init: { method?: "GET" | "POST"; body?: unknown; query?: Record<string, string | number | undefined> } = {}): Promise<T> {
  const res = await vtexRequest<T>({ path: `${BASE}${path}`, auth: await adminAuth(), timeoutMs: 20000, ...init });
  return res.data;
}

export function listQuotes(customerId: string, pageSize = 50) {
  return call<{ items?: VtexQuoteListItem[]; totalItems?: number }>("", { query: { customerId, pageNumber: 1, pageSize } });
}

/** One quote, or null on 404 (QUOTE_NOT_FOUND). */
export async function getQuote(id: string): Promise<VtexQuote | null> {
  try {
    return await call<VtexQuote>(`/${enc(id)}`);
  } catch (err) {
    if (err instanceof VtexHttpError && err.status === 404) return null;
    throw err;
  }
}

export async function listComments(id: string): Promise<VtexQuoteComment[]> {
  const res = await call<{ items?: VtexQuoteComment[] }>(`/${enc(id)}/comments`, { query: { pageSize: 100 } });
  return res?.items ?? [];
}

export async function listVersions(id: string): Promise<VtexQuoteVersion[]> {
  const res = await call<{ items?: VtexQuoteVersion[] }>(`/${enc(id)}/versions`, { query: { pageSize: 100 } });
  return res?.items ?? [];
}

// ---------- Writes (only when ORDER_PLACEMENT_ENABLED=true) ----------

export function createQuote(body: unknown) {
  return call<VtexQuote>("", { method: "POST", body });
}

export function addComment(id: string, body: { content: string; visibility: "Public" | "Internal" }) {
  return call<VtexQuoteComment>(`/${enc(id)}/comments`, { method: "POST", body });
}

export function submitQuote(id: string) {
  return call<VtexQuote>(`/${enc(id)}/actions/submit`, { method: "POST" });
}
