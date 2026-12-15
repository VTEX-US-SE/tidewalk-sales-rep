import { describe, expect, it } from "vitest";

import type { OmsOrder } from "../vtex/oms";
import { authorizeOrder, buildTimeline, mapOrderDetail, mapPackages, safeUrl } from "./order-detail";
import { portfolioFromScope } from "./portfolio";

describe("authorizeOrder", () => {
  const assigned = portfolioFromScope(["c-1"]);
  const listed = [[{ orderId: "1683720500003-01" }], []];

  it("allows an order OMS lists under the acting customer, in the rep's portfolio", () => {
    expect(authorizeOrder(assigned, "c-1", "1683720500003-01", listed)).toEqual({ ok: true });
    expect(authorizeOrder({ mode: "all" }, "c-9", "1683720500003-01", [[], [{ orderId: "1683720500003-01" }]])).toEqual({ ok: true });
  });
  it("refuses when the contract is not in the rep's portfolio, even if the order matches", () => {
    expect(authorizeOrder(assigned, "c-9", "1683720500003-01", listed)).toEqual({ ok: false, reason: "not_in_portfolio" });
  });
  it("refuses an order OMS does not list for the customer", () => {
    expect(authorizeOrder(assigned, "c-1", "1683720500001-01", listed)).toEqual({ ok: false, reason: "not_customer_order" });
    expect(authorizeOrder(assigned, "c-1", "1683720500003-01", [[], []])).toEqual({ ok: false, reason: "not_customer_order" });
  });
  it("needs an exact id: a text-search near match does not count", () => {
    expect(authorizeOrder(assigned, "c-1", "1683720500003", listed)).toEqual({ ok: false, reason: "not_customer_order" });
  });
  it("refuses malformed order ids", () => {
    expect(authorizeOrder(assigned, "c-1", "../orders", listed)).toEqual({ ok: false, reason: "invalid_order" });
    expect(authorizeOrder(assigned, "c-1", 42, listed)).toEqual({ ok: false, reason: "invalid_order" });
  });
});

describe("package → tracking", () => {
  const items = [
    { id: "101", name: "Top Black 8" },
    { id: "102", name: "Logo White 9" },
  ];

  it("maps courier, tracking and invoice, and resolves items by itemIndex", () => {
    const [p] = mapPackages(
      [
        {
          courier: "UPS",
          trackingNumber: "1Z999AA10123456784",
          trackingUrl: "https://www.ups.com/track?tracknum=1Z999AA10123456784",
          invoiceNumber: "INV-0042",
          invoiceUrl: "https://erp.example.com/invoices/INV-0042.pdf",
          invoiceValue: 123450,
          issuanceDate: "2026-12-16T14:00:00Z",
          items: [{ itemIndex: 1, quantity: 12 }, { itemIndex: 7, quantity: 1 }],
          courierStatus: { finished: true, deliveredDate: "2026-12-18T10:00:00Z" },
        },
      ],
      items,
    );
    expect(p).toEqual({
      courier: "UPS",
      trackingNumber: "1Z999AA10123456784",
      trackingUrl: "https://www.ups.com/track?tracknum=1Z999AA10123456784",
      invoiceNumber: "INV-0042",
      invoiceUrl: "https://erp.example.com/invoices/INV-0042.pdf",
      invoiceValue: 1234.5,
      issuanceDate: "2026-12-16T14:00:00.000Z",
      deliveredAt: "2026-12-18T10:00:00.000Z",
      items: [{ skuId: "102", name: "Logo White 9", quantity: 12 }],
    });
  });

  it("keeps a package with no tracking yet, without inventing values", () => {
    const [p] = mapPackages([{ invoiceNumber: "INV-1", trackingNumber: "", trackingUrl: null, items: [] }]);
    expect(p.invoiceNumber).toBe("INV-1");
    expect(p.trackingNumber).toBeUndefined();
    expect(p.trackingUrl).toBeUndefined();
    expect(p.deliveredAt).toBeUndefined();
  });

  it("drops tracking and invoice URLs that are not http(s)", () => {
    expect(safeUrl("javascript:alert(1)")).toBeUndefined();
    expect(safeUrl("/relative/path")).toBeUndefined();
    expect(safeUrl("  ")).toBeUndefined();
    expect(safeUrl("http://carrier.example/t/1")).toBe("http://carrier.example/t/1");
    const [p] = mapPackages([{ trackingUrl: "javascript:alert(1)", invoiceUrl: "data:text/html,x" }]);
    expect(p.trackingUrl).toBeUndefined();
    expect(p.invoiceUrl).toBeUndefined();
  });

  it("returns no packages when the order is not invoiced", () => {
    expect(mapPackages(undefined)).toEqual([]);
    expect(mapPackages(null)).toEqual([]);
  });
});

describe("buildTimeline", () => {
  const base = { creationDate: "2026-12-15T19:34:59Z", authorizedDate: "2026-12-15T19:36:00Z", invoicedDate: null };

  it("marks the reached step and dates only what VTEX recorded", () => {
    const t = buildTimeline({ ...base, status: "ready-for-handling" });
    expect(t.map((s) => [s.stage, s.state])).toEqual([
      ["created", "done"],
      ["approved", "current"],
      ["handling", "upcoming"],
      ["invoiced", "upcoming"],
    ]);
    expect(t[0].date).toBe("2026-12-15T19:34:59.000Z");
    expect(t[2].date).toBeUndefined();
  });

  it("ends with a canceled step after the last dated step", () => {
    const t = buildTimeline({ ...base, status: "canceled" });
    expect(t.map((s) => [s.stage, s.state])).toEqual([
      ["created", "done"],
      ["approved", "done"],
      ["canceled", "current"],
    ]);
  });

  it("uses the package issuance date when the order has no invoicedDate", () => {
    const t = buildTimeline({ ...base, status: "invoiced" }, [{ issuanceDate: "2026-12-16T14:00:00.000Z", items: [] }]);
    expect(t[3]).toMatchObject({ stage: "invoiced", state: "done", date: "2026-12-16T14:00:00.000Z" });
  });
});

describe("mapOrderDetail", () => {
  const order: OmsOrder = {
    orderId: "1683720500003-01",
    status: "window-to-cancel",
    creationDate: "2026-12-15T19:38:38Z",
    value: 209800,
    totals: [
      { id: "Items", name: "Total dos Itens", value: 208800 },
      { id: "Discounts", value: 0 },
      { id: "Shipping", value: 1000 },
      { id: "Tax", value: 0 },
    ],
    items: [
      { id: "101", productId: "11", name: "Top Black W 6.5-7", quantity: 24, price: 2900, sellingPrice: 2900, listPrice: 3500, imageUrl: "https://img/101-55-55.jpg" },
      { id: "999", productId: "99", name: "Retired SKU", quantity: 12, price: 1000 },
    ],
    shippingData: {
      address: { receiverName: "Dock 4", street: "100 Main St", city: "Denver", state: "CO", postalCode: "80202", country: "USA" },
      logisticsInfo: [
        // Not in item order on purpose: joined by itemIndex.
        { itemIndex: 1, selectedSla: "Standard Delivery (East)", deliveryIds: [{ warehouseId: "wh-us-east", courierName: "East - ships from New York DC" }] },
        { itemIndex: 0, selectedSla: "Standard Delivery (West)", shippingEstimateDate: "2026-12-18T19:38:38Z", deliveryIds: [{ warehouseId: "wh-us-west", courierName: "West - ships from Colorado DC" }] },
      ],
    },
    customData: { customApps: [{ id: "tidewalk", fields: { poNumber: "PO-104233", placedBy: "Ana Rep (ana)" } }] },
    openTextField: null,
    packageAttachment: { packages: [] },
  };

  it("maps lines, DCs, totals, PO and ship-to; only catalog SKUs are reorderable", () => {
    const d = mapOrderDetail(order, { contractId: "c-1", skus: new Map([["101", { color: "Black", size: "W 6.5-7 / M 5.5-6", image: "https://img/101.jpg" }]]) });
    expect(d.lines[0]).toMatchObject({ skuId: "101", color: "Black", image: "https://img/101.jpg", price: 29, listPrice: 35, total: 696, dc: "West", sla: "Standard Delivery (West)", reorderable: true });
    expect(d.lines[1]).toMatchObject({ skuId: "999", color: undefined, dc: "East", reorderable: false });
    expect(d.totals).toEqual({ items: 2088, discounts: 0, shipping: 10, tax: 0, total: 2098 });
    expect(d.poNumber).toBe("PO-104233");
    expect(d.placedByRep).toBe("Ana Rep (ana)");
    expect(d.note).toBeUndefined();
    expect(d.packages).toEqual([]);
    expect(d.shipTo).toMatchObject({ receiverName: "Dock 4", city: "Denver", state: "CO", postalCode: "80202" });
    expect(d.contractId).toBe("c-1");
  });
});
