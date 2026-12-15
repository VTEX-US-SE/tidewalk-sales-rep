import { describe, expect, it } from "vitest";
import { dcOf, mapSimulation, type SimResponse } from "./simulation";

const names = { "wh-us-east": "New York DC (East)", "wh-us-west": "Colorado DC (West)" };

// Shape captured from POST /api/checkout/pub/orderForms/simulation?sc=1 (one SKU in stock, one without).
const sim = (warehouseId: string, slaId: string): SimResponse => ({
  items: [
    { id: "31", requestIndex: 0, quantity: 6, price: 4990, listPrice: 4990, sellingPrice: 4990, availability: "available" },
    { id: "32", requestIndex: 1, quantity: 6, price: 4990, listPrice: 4990, sellingPrice: 4990, availability: "withoutStock" },
  ],
  logisticsInfo: [
    { itemIndex: 0, slas: [{ id: slaId, price: 1000, shippingEstimate: "3bd", deliveryIds: [{ warehouseId, dockId: "dock" }] }] },
    { itemIndex: 1, slas: [] },
  ],
  totals: [{ id: "Items", value: 59880 }],
});

const req = [
  { skuId: "31", quantity: 6 },
  { skuId: "32", quantity: 6 },
];

describe("mapSimulation", () => {
  it("maps the East warehouse to the East DC", () => {
    const out = mapSimulation(req, sim("wh-us-east", "Standard Delivery (East)"), names);
    expect(out.lines[0]).toMatchObject({ skuId: "31", available: true, price: 49.9, dc: "East", warehouseName: "New York DC (East)", slaId: "Standard Delivery (East)", shippingEstimate: "3bd" });
  });
  it("maps the West warehouse to the West DC", () => {
    expect(mapSimulation(req, sim("wh-us-west", "Standard Delivery (West)"), names).lines[0].dc).toBe("West");
  });
  it("marks items without stock unavailable with no DC, and leaves them out of totals", () => {
    const out = mapSimulation(req, sim("wh-us-east", "Standard Delivery (East)"), names);
    expect(out.lines[1]).toMatchObject({ skuId: "32", available: false, dc: "Unknown" });
    expect(out.subtotal).toBe(299.4);
    expect(out.shipping).toBe(10);
    expect(out.total).toBe(309.4);
  });
  it("returns Unknown for a warehouse whose name has no region", () => {
    expect(dcOf("wh-1", { "wh-1": "Main warehouse" })).toBe("Unknown");
    expect(dcOf(undefined)).toBe("Unknown");
  });
});
