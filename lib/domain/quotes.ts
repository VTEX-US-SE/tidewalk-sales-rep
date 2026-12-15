import type { Customer, QuoteActions, QuoteComment, QuoteLine, QuoteStatus, QuoteSummary, QuoteVersion } from "../contract";
import type { Portfolio } from "./portfolio";
import { authorizeContract } from "./portfolio";
import { cleanText, CUSTOM_APP_ID } from "./order-plan";

// Quotes for the acting customer. Pure: payload builder, authorization, status rules and
// mappers, so the dry run and the unit tests show exactly what is sent to VTEX.
//
// Documented flow (Quotes API, Admin role):
//  1. POST /api/quoting/quotes                      Draft quote; `origin: "SalesApp"`; the Admin
//     must send `negotiation.customer` (here: the contract id, the buyer organization).
//     Only `id`, `seller` and `quantity` are accepted per item; prices come from Checkout.
//     The rep is recorded in `negotiation.customData.customApps.tidewalk` (serialized string).
//  2. POST /api/quoting/quotes/{quoteId}/comments   Public comment: who prepared it, and the note.
//     (Create has no free-text field; `requesterDescription` exists only on import.)

export const QUOTE_STATUSES: readonly QuoteStatus[] = ["Draft", "Requested", "InReview", "Reviewed", "Declined", "Expired", "ConvertedToCart"];
export const QUOTE_ID = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;
export const MAX_COMMENT = 4000; // documented limit (COMMENT_CONTENT_INVALID)
const MAX_LABEL = 200;

export interface QuoteRep {
  userId: string;
  name: string;
  login: string;
  email?: string;
}

export interface QuotePlanInput {
  customer: Pick<Customer, "contractId" | "corporateName">;
  lines: { skuId: string; quantity: number }[];
  rep: QuoteRep;
  postalCode?: string;
  label?: string;
  note?: string;
  /** For the default label, MM/DD/YYYY. */
  today: Date;
}

export interface QuoteStep {
  name: string;
  method: "POST";
  path: string;
  body: unknown;
}

const usDate = (d: Date) => d.toLocaleDateString("en-US", { month: "2-digit", day: "2-digit", year: "numeric", timeZone: "UTC" });

export function repLabel(rep: Pick<QuoteRep, "name" | "login">): string {
  return `${cleanText(rep.name, 80)} (${cleanText(rep.login, 80)})`;
}

export function quoteLabel(input: Pick<QuotePlanInput, "label" | "customer" | "today">): string {
  const own = cleanText(input.label, MAX_LABEL);
  if (own) return own;
  return `${cleanText(input.customer.corporateName, 120)} · ${usDate(input.today)}`.slice(0, MAX_LABEL);
}

/** Body of "Create quote". */
export function createQuoteBody(input: QuotePlanInput) {
  const zip = cleanText(input.postalCode, 10);
  return {
    origin: "SalesApp" as const,
    label: quoteLabel(input),
    negotiation: {
      items: input.lines.map((l) => ({ id: l.skuId, seller: "1", quantity: l.quantity })),
      customer: { id: input.customer.contractId },
      ...(zip ? { serviceLocation: { type: "Remote" as const, postalCode: zip } } : {}),
      customData: {
        customApps: {
          [CUSTOM_APP_ID]: JSON.stringify({
            placedBy: repLabel(input.rep),
            repUserId: input.rep.userId,
            repEmail: cleanText(input.rep.email, 120) || undefined,
          }),
        },
      },
    },
  };
}

/** The first comment: who prepared the quote and for whom, then the rep's note. */
export function attributionComment(input: Pick<QuotePlanInput, "rep" | "customer" | "note">) {
  const note = cleanNote(input.note);
  const head = `Prepared by ${repLabel(input.rep)} for ${cleanText(input.customer.corporateName, 120)} via Tidewalk Sales Rep.`;
  return { content: (note ? `${head}\n\n${note}` : head).slice(0, MAX_COMMENT), visibility: "Public" as const };
}

/** A later comment by the rep, signed (VTEX records the app's admin user as the author). */
export function repComment(rep: Pick<QuoteRep, "name" | "login">, content: string) {
  const text = cleanNote(content);
  if (!text) return null;
  return { content: `${text}\n\n— ${repLabel(rep)}`.slice(0, MAX_COMMENT), visibility: "Public" as const };
}

/** Keeps line breaks, drops other control characters and angle brackets. */
export function cleanNote(value: string | undefined | null, max = 3000): string {
  return (value ?? "")
    .replace(/\r\n?/g, "\n")
    .replace(/[\u0000-\u0009\u000b-\u001f\u007f<>]/g, " ")
    .replace(/[ \t]+/g, " ")
    .replace(/\n{3,}/g, "\n\n")
    .trim()
    .slice(0, max);
}

export function buildQuotePlan(input: QuotePlanInput): QuoteStep[] {
  return [
    { name: "Create the quote (Draft) for the customer", method: "POST", path: "/api/quoting/quotes", body: createQuoteBody(input) },
    { name: "Comment: who prepared it, and the note", method: "POST", path: "/api/quoting/quotes/{quoteId}/comments", body: attributionComment(input) },
  ];
}

// ---------- Authorization ----------

export type QuoteAccess = { ok: true } | { ok: false; reason: "invalid_id" | "not_found" };

/**
 * May the rep see or act on this quote? The acting contract must be in the rep's portfolio
 * (checked by the caller with authorizeContract), and the quote must belong to that contract.
 * Missing and foreign quotes give the same answer, so ids cannot be probed.
 */
export function authorizeQuote(quoteId: unknown, quote: { negotiation?: { customer?: { id?: string } } } | null, actingContractId: string): QuoteAccess {
  if (typeof quoteId !== "string" || !QUOTE_ID.test(quoteId)) return { ok: false, reason: "invalid_id" };
  if (!quote || quote.negotiation?.customer?.id !== actingContractId) return { ok: false, reason: "not_found" };
  return { ok: true };
}

/** Portfolio gate for quote writes: the draft's contract must be the acting one and in the portfolio. */
export function authorizeQuoteDraft(portfolio: Portfolio, actingContractId: string | null | undefined, draftContractId: unknown) {
  if (!actingContractId || draftContractId !== actingContractId) return { ok: false as const, reason: "not_acting_customer" as const };
  return authorizeContract(portfolio, draftContractId, true);
}

/** List results scoped to the contract (defense in depth: the list filter is a search index). */
export function ownQuotes<T extends { customerId?: string }>(items: T[] | undefined, contractId: string): T[] {
  return (items ?? []).filter((q) => q.customerId === contractId);
}

// ---------- Status rules (Quotes API docs) ----------

const LABELS: Record<QuoteStatus, string> = {
  Draft: "Draft",
  Requested: "Submitted",
  InReview: "In review",
  Reviewed: "Reviewed",
  Declined: "Declined",
  Expired: "Expired",
  ConvertedToCart: "Converted to cart",
};

export function quoteStatusLabel(status: string): string {
  return LABELS[status as QuoteStatus] ?? status;
}

/**
 * - Comments: not in Declined or ConvertedToCart (409 QUOTE_NOT_COMMENTABLE).
 * - Submit: Draft only, and only by the quote's creator (this app's admin user).
 * - Convert: any status but Declined, Expired, ConvertedToCart (422 QUOTE_ALREADY_CONVERTED).
 */
export function quoteActions(q: { status: string; createdBy?: string; itemCount: number }, appUserId: string | undefined): QuoteActions {
  const s = q.status as QuoteStatus;
  return {
    comment: s !== "Declined" && s !== "ConvertedToCart",
    submit: s === "Draft" && q.itemCount > 0 && !!appUserId && q.createdBy === appUserId,
    toCart: s !== "Declined" && s !== "Expired" && s !== "ConvertedToCart" && q.itemCount > 0,
  };
}

// ---------- Mappers ----------

const money = (n: unknown) => (typeof n === "number" && Number.isFinite(n) ? Math.round(n * 100) / 100 : 0);

export function mapQuoteSummary(q: {
  id: string;
  status: QuoteStatus;
  origin?: string;
  label?: string;
  createdAt: string;
  lastUpdate?: string;
  expiresAt?: string;
  latestVersionNumber?: number;
  amount?: number;
  totalQuantity?: number;
}): QuoteSummary {
  return {
    id: q.id,
    label: q.label || undefined,
    status: q.status,
    statusLabel: quoteStatusLabel(q.status),
    total: money(q.amount),
    units: q.totalQuantity ?? 0,
    createdAt: q.createdAt,
    lastUpdate: q.lastUpdate,
    expiresAt: q.expiresAt,
    version: q.latestVersionNumber || undefined,
    fromSalesApp: q.origin === "SalesApp",
  };
}

export function mapQuoteLines(
  items: { id: string; name?: string; seller: string; quantity: number; productId?: string; charge?: { value?: { amount?: number; basis?: { unitPrice?: number } } } }[] | undefined,
  skuInfo: Map<string, { color: string; size: string; image?: string; name?: string }>,
): QuoteLine[] {
  return (items ?? []).map((it) => {
    const amount = it.charge?.value?.amount;
    const basis = it.charge?.value?.basis?.unitPrice;
    // `amount` is the line's final charge; the unit price is derived from it.
    const unit = typeof amount === "number" && it.quantity > 0 ? amount / it.quantity : basis ?? 0;
    const info = skuInfo.get(it.id);
    return {
      skuId: it.id,
      productId: it.productId,
      name: info?.name || it.name || `SKU ${it.id}`,
      color: info?.color,
      size: info?.size,
      image: info?.image,
      seller: it.seller,
      quantity: it.quantity,
      unitPrice: money(unit),
      listPrice: typeof basis === "number" && basis > unit ? money(basis) : undefined,
      total: money(typeof amount === "number" ? amount : unit * it.quantity),
    };
  });
}

export function mapQuoteComments(list: { id: string; content: string; authorType: string; visibility?: string; createdAt: string }[]): QuoteComment[] {
  return list
    .filter((c) => c.visibility !== "Internal")
    .map((c) => ({ id: c.id, content: c.content, author: c.authorType === "Customer" ? "Customer" : "Sales", createdAt: c.createdAt }));
}

export function mapQuoteVersions(list: { id: string; versionNumber: number; sealedAt: string }[]): QuoteVersion[] {
  return list.map((v) => ({ id: v.id, number: v.versionNumber, sealedAt: v.sealedAt })).sort((a, b) => b.number - a.number);
}

/** The rep recorded at creation, from the `tidewalk` custom app. */
export function quoteCreatedByRep(customApps: Record<string, string> | undefined): string | undefined {
  const raw = customApps?.[CUSTOM_APP_ID];
  if (!raw) return undefined;
  try {
    const v = JSON.parse(raw) as { placedBy?: unknown };
    return typeof v.placedBy === "string" && v.placedBy ? v.placedBy : undefined;
  } catch {
    return undefined;
  }
}
