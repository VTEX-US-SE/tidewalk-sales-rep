import type { OrderDetail, OrderLine, OrderPackage, OrderStage, OrderTimelineStep } from "../contract";
import type { OmsOrder, OmsPackage } from "../vtex/oms";
import { authorizeContract, type Portfolio, type PortfolioDecision } from "./portfolio";
import { statusLabel } from "./orders";
import { dcOf, type WarehouseNames } from "./simulation";

// OMS order (GET /api/oms/pvt/orders/{orderId}) → OrderDetail, and who may read it. Pure, unit-tested.

const ORDER_ID = /^[A-Za-z0-9-]{1,40}$/;

export function isOrderId(value: unknown): value is string {
  return typeof value === "string" && ORDER_ID.test(value);
}

export type OrderAccess = { ok: true } | { ok: false; reason: Extract<PortfolioDecision, { ok: false }>["reason"] | "invalid_order" | "not_customer_order" };

/**
 * May the rep read `orderId` while acting for `contractId`?
 * 1. The contract must be in the rep's portfolio (same rule as every customer read).
 * 2. The order must belong to that customer: OMS must list it under the customer's corporate
 *    document or buyer email (`listed` = results of `q={orderId}` with those filters). The email
 *    on the order itself is masked, so the OMS filter is the reliable owner check. `q` is a text
 *    search, so only an exact orderId counts.
 */
export function authorizeOrder(portfolio: Portfolio, contractId: unknown, orderId: unknown, listed: { orderId: string }[][]): OrderAccess {
  const contract = authorizeContract(portfolio, contractId, true);
  if (!contract.ok) return contract;
  if (!isOrderId(orderId)) return { ok: false, reason: "invalid_order" };
  if (!listed.flat().some((o) => o.orderId === orderId)) return { ok: false, reason: "not_customer_order" };
  return { ok: true };
}

const money = (cents: number | null | undefined) => Math.round(cents ?? 0) / 100;
const text = (v: string | null | undefined) => (typeof v === "string" && v.trim() ? v.trim() : undefined);

/** The URL when it is an absolute http(s) URL; anything else (javascript:, relative, junk) is dropped. */
export function safeUrl(raw: string | null | undefined): string | undefined {
  const v = text(raw);
  if (!v) return undefined;
  try {
    const u = new URL(v);
    return u.protocol === "https:" || u.protocol === "http:" ? u.toString() : undefined;
  } catch {
    return undefined;
  }
}

function iso(raw: string | null | undefined): string | undefined {
  const v = text(raw);
  if (!v) return undefined;
  const d = new Date(v);
  return Number.isNaN(d.getTime()) ? undefined : d.toISOString();
}

/** Packages (invoices and shipments) with their tracking data; items resolved by itemIndex. */
export function mapPackages(packages: OmsPackage[] | null | undefined, items: { id: string; name: string }[] = []): OrderPackage[] {
  return (packages ?? []).map((p) => ({
    courier: text(p.courier),
    trackingNumber: text(p.trackingNumber),
    trackingUrl: safeUrl(p.trackingUrl),
    invoiceNumber: text(p.invoiceNumber),
    invoiceUrl: safeUrl(p.invoiceUrl),
    invoiceValue: typeof p.invoiceValue === "number" ? money(p.invoiceValue) : undefined,
    issuanceDate: iso(p.issuanceDate),
    deliveredAt: p.courierStatus?.finished ? iso(p.courierStatus.deliveredDate) : undefined,
    items: (p.items ?? []).flatMap((it) => {
      const item = items[it.itemIndex];
      return item ? [{ skuId: item.id, name: item.name, quantity: it.quantity }] : [];
    }),
  }));
}

// OMS statuses → the step reached. Doc: "Order flow and status" (help.vtex.com).
const STAGE_OF: Record<string, Exclude<OrderStage, "canceled">> = {
  "order-created": "created",
  "order-accepted": "created",
  "on-order-completed": "created",
  "order-completed": "created",
  "payment-pending": "created",
  "waiting-for-authorization": "created",
  "authorize-fulfillment": "created",
  "approve-payment": "created",
  "waiting-for-sellers-confirmation": "created",
  "payment-approved": "approved",
  "window-to-cancel": "approved",
  "waiting-ffmt-authorization": "approved",
  "ready-for-handling": "approved",
  "start-handling": "handling",
  handling: "handling",
  "waiting-for-fulfillment": "handling",
  invoice: "handling",
  invoiced: "invoiced",
  "invoice-after-cancellation-deny": "invoiced",
};
const CANCELED = new Set(["canceled", "cancel", "canceling", "cancellation-requested"]);
const STEPS: { stage: Exclude<OrderStage, "canceled">; label: string }[] = [
  { stage: "created", label: "Placed" },
  { stage: "approved", label: "Approved" },
  { stage: "handling", label: "Handling" },
  { stage: "invoiced", label: "Invoiced" },
];

/** Fixed steps with the reached one marked; dates only where VTEX records them. */
export function buildTimeline(order: Pick<OmsOrder, "status" | "creationDate" | "authorizedDate" | "invoicedDate">, packages: OrderPackage[] = []): OrderTimelineStep[] {
  const dates: Partial<Record<OrderStage, string | undefined>> = {
    created: iso(order.creationDate),
    approved: iso(order.authorizedDate),
    invoiced: iso(order.invoicedDate) ?? packages.find((p) => p.issuanceDate)?.issuanceDate,
  };
  const canceled = CANCELED.has(order.status);
  const reached = STAGE_OF[order.status];
  // Canceled: steps up to the last one VTEX dated, then the canceled step.
  const at = canceled
    ? Math.max(0, ...STEPS.map((s, i) => (dates[s.stage] ? i : 0)))
    : reached
      ? STEPS.findIndex((s) => s.stage === reached)
      : 0;
  const steps: OrderTimelineStep[] = STEPS.map((s, i) => ({
    stage: s.stage,
    label: s.label,
    state: i < at || (i === at && (canceled || s.stage === "invoiced")) ? "done" : i === at ? "current" : "upcoming",
    date: i <= at ? dates[s.stage] : undefined,
  }));
  if (!canceled) return steps;
  return [...steps.slice(0, at + 1), { stage: "canceled", label: order.status === "cancellation-requested" ? "Cancellation requested" : "Canceled", state: "current" }];
}

function openText(v: OmsOrder["openTextField"]): string | undefined {
  if (typeof v === "string") return text(v);
  return text(v?.value);
}

export interface CatalogSku {
  productName?: string;
  color: string;
  size: string;
  image?: string;
}

/**
 * The full detail. `skus` maps skuId → catalog SKU in the customer's trade policy; a line
 * without one keeps its order name and is not reorderable.
 */
export function mapOrderDetail(
  order: OmsOrder,
  opts: { contractId: string; names?: WarehouseNames; skus?: Map<string, CatalogSku> },
): OrderDetail {
  const items = order.items ?? [];
  const logistics = order.shippingData?.logisticsInfo ?? [];
  const lines: OrderLine[] = items.map((it, i) => {
    const li = logistics.find((l) => l.itemIndex === i);
    const delivery = li?.deliveryIds?.find((d) => d.warehouseId) ?? li?.deliveryIds?.[0];
    const sku = opts.skus?.get(it.id);
    const unit = it.sellingPrice ?? it.price ?? 0;
    return {
      skuId: it.id,
      productId: it.productId,
      name: sku?.productName ?? it.name,
      color: sku?.color,
      size: sku?.size,
      image: sku?.image ?? text(it.imageUrl),
      quantity: it.quantity,
      price: money(unit),
      listPrice: it.listPrice && it.listPrice > unit ? money(it.listPrice) : undefined,
      total: money(unit * it.quantity),
      dc: dcOf(delivery?.warehouseId, opts.names),
      shipsFrom: text(delivery?.courierName) ?? (delivery?.warehouseId ? opts.names?.[delivery.warehouseId] : undefined),
      sla: text(li?.selectedSla),
      shippingEstimateDate: iso(li?.shippingEstimateDate),
      reorderable: Boolean(sku),
    };
  });

  const total = (id: string) => money(order.totals?.find((t) => t.id === id)?.value);
  const packages = mapPackages(order.packageAttachment?.packages, items);
  const a = order.shippingData?.address;
  const tidewalk = order.customData?.customApps?.find((c) => c.id === "tidewalk")?.fields;

  return {
    orderId: order.orderId,
    contractId: opts.contractId,
    createdAt: iso(order.creationDate) ?? "",
    status: order.status,
    statusLabel: statusLabel(order.status),
    canceled: CANCELED.has(order.status),
    timeline: buildTimeline(order, packages),
    lines,
    shipTo:
      a && a.street && a.city
        ? {
            receiverName: text(a.receiverName),
            street: a.street,
            number: text(a.number),
            complement: text(a.complement),
            city: a.city,
            state: a.state ?? "",
            postalCode: a.postalCode ?? "",
            country: a.country || "USA",
          }
        : undefined,
    totals: {
      items: total("Items"),
      discounts: total("Discounts"),
      shipping: total("Shipping"),
      tax: total("Tax"),
      total: money(order.value),
    },
    note: openText(order.openTextField),
    poNumber: text(tidewalk?.poNumber),
    placedByRep: text(tidewalk?.placedBy),
    packages,
  };
}
