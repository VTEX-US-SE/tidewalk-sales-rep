import type { Dc, SimulatedLine, Simulation } from "../contract";

// Checkout simulation → per-line price, availability and the DC that ships it. Pure, unit-tested.
// The DC comes from logisticsInfo[].slas[].deliveryIds[].warehouseId; its East/West label
// comes from the warehouse name in the Logistics API (e.g. "New York DC (East)").
// Nothing here assumes ZIP ranges: the account's shipping policies decide.

export interface SimItem {
  id: string;
  requestIndex?: number;
  quantity: number;
  price?: number;
  listPrice?: number;
  sellingPrice?: number;
  availability?: string;
}

export interface SimSla {
  id: string;
  price?: number;
  shippingEstimate?: string;
  deliveryIds?: { warehouseId?: string; dockId?: string }[];
}

export interface SimResponse {
  items?: SimItem[];
  logisticsInfo?: { itemIndex: number; slas?: SimSla[] }[];
  totals?: { id: string; value: number }[];
}

export type WarehouseNames = Record<string, string>;

/** "East" / "West" from a warehouse name or id; "Unknown" when neither says. */
export function dcOf(warehouseId: string | undefined, names: WarehouseNames = {}): Dc {
  if (!warehouseId) return "Unknown";
  const text = `${names[warehouseId] ?? ""} ${warehouseId}`;
  if (/\beast\b/i.test(text)) return "East";
  if (/\bwest\b/i.test(text)) return "West";
  return "Unknown";
}

const toMoney = (cents: number | undefined) => Math.round(cents ?? 0) / 100;

/** The SLA a line would ship with: the cheapest one, then the fastest. */
export function pickSla(slas: SimSla[] | undefined): SimSla | undefined {
  if (!slas?.length) return undefined;
  return [...slas].sort((a, b) => (a.price ?? 0) - (b.price ?? 0))[0];
}

export interface MappedLine extends SimulatedLine {
  warehouseId?: string;
  warehouseName?: string;
  slaId?: string;
}

/**
 * Maps a simulation to one line per requested SKU, in request order.
 * `requested` is what the caller sent (the response can merge or reorder items).
 */
export function mapSimulation(
  requested: { skuId: string; quantity: number }[],
  sim: SimResponse,
  names: WarehouseNames = {},
): Simulation & { lines: MappedLine[] } {
  const items = sim.items ?? [];
  const lines: MappedLine[] = requested.map((req, i) => {
    const idx = items.findIndex((it) => (it.requestIndex ?? -1) === i);
    const at = idx >= 0 ? idx : items.findIndex((it) => it.id === req.skuId);
    const it = at >= 0 ? items[at] : undefined;
    const sla = pickSla(sim.logisticsInfo?.find((l) => l.itemIndex === at)?.slas);
    const warehouseId = sla?.deliveryIds?.find((d) => d.warehouseId)?.warehouseId;
    const available = Boolean(it && it.availability === "available" && sla);
    return {
      skuId: req.skuId,
      quantity: req.quantity,
      available,
      price: toMoney(it?.sellingPrice ?? it?.price),
      listPrice: it?.listPrice ? toMoney(it.listPrice) : undefined,
      dc: available ? dcOf(warehouseId, names) : "Unknown",
      shippingEstimate: sla?.shippingEstimate,
      warehouseId,
      warehouseName: warehouseId ? names[warehouseId] : undefined,
      slaId: sla?.id,
      shippingCents: sla?.price ?? 0,
    } as MappedLine & { shippingCents: number };
  });

  const subtotalCents = lines.reduce((n, l) => (l.available ? n + Math.round(l.price * 100) * l.quantity : n), 0);
  const shippingCents = (lines as (MappedLine & { shippingCents: number })[]).reduce((n, l) => (l.available ? n + l.shippingCents : n), 0);
  for (const l of lines as (MappedLine & { shippingCents?: number })[]) delete l.shippingCents;
  return {
    lines,
    subtotal: subtotalCents / 100,
    shipping: shippingCents / 100,
    total: (subtotalCents + shippingCents) / 100,
  };
}
