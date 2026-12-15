import type { OrderSummary } from "../contract";

// OMS list → OrderSummary. Pure, unit-tested.

const LABELS: Record<string, string> = {
  "order-created": "Created",
  "order-completed": "Completed",
  "on-order-completed": "Completed",
  "payment-pending": "Payment pending",
  "payment-approved": "Payment approved",
  "waiting-for-authorization": "Waiting for approval",
  "approve-payment": "Approving payment",
  "window-to-cancel": "Window to cancel",
  "ready-for-handling": "Ready for handling",
  "start-handling": "Handling",
  handling: "Handling",
  "waiting-ffmt-authorization": "Waiting for fulfillment",
  invoiced: "Invoiced",
  "invoice-after-cancellation-deny": "Invoiced",
  canceled: "Canceled",
  "cancellation-requested": "Cancellation requested",
  incomplete: "Incomplete",
};

export function statusLabel(status: string): string {
  return LABELS[status] ?? status.replace(/-/g, " ").replace(/^\w/, (c) => c.toUpperCase());
}

export function mapOrders(
  lists: { orderId: string; creationDate: string; status: string; totalValue: number; totalItems?: number }[][],
  placedBy: Record<string, string | undefined> = {},
): OrderSummary[] {
  const seen = new Map<string, OrderSummary>();
  for (const o of lists.flat()) {
    if (seen.has(o.orderId)) continue;
    seen.set(o.orderId, {
      orderId: o.orderId,
      createdAt: new Date(o.creationDate).toISOString(),
      status: o.status,
      statusLabel: statusLabel(o.status),
      total: Math.round(o.totalValue) / 100,
      items: o.totalItems ?? 0,
      placedByRep: placedBy[o.orderId],
    });
  }
  return [...seen.values()].sort((a, b) => b.createdAt.localeCompare(a.createdAt));
}
