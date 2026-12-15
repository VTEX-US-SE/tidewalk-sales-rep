import type { OrderDraft } from "@/lib/contract";
import { mapOrders } from "@/lib/domain/orders";
import { mapSimulation } from "@/lib/domain/simulation";
import { cleanText } from "@/lib/domain/order-plan";
import { ApiFailure, handler, json, readJson, requireRep } from "@/lib/server/api";
import { ForbiddenCustomerError, getCustomerContext } from "@/lib/server/customers";
import { dryRunPlan, placeOrder } from "@/lib/server/place-order";
import { parseLines } from "@/lib/server/validate";
import { simulate } from "@/lib/vtex/checkout";
import { orderPlacementEnabled } from "@/lib/vtex/config";
import { warehouseNames } from "@/lib/vtex/logistics";
import { getOrder, listOrders } from "@/lib/vtex/oms";

// Placement makes about ten VTEX calls in sequence; steps 8-10 must not be cut off midway.
export const maxDuration = 60;

async function context(rep: Awaited<ReturnType<typeof requireRep>>, contractId: string | null | undefined) {
  if (!contractId) throw new ApiFailure("forbidden", "Pick a customer first", 409);
  try {
    return await getCustomerContext(rep.portfolio, contractId);
  } catch (err) {
    if (err instanceof ForbiddenCustomerError) throw new ApiFailure("forbidden", err.message, 403);
    throw err;
  }
}

// GET → the acting customer's orders from OMS, filtered by the contract's corporate
// document (clientCorporateDoc) and by the buyer email (clientEmail), merged.
export const GET = handler(async () => {
  const rep = await requireRep();
  const { customer, buyer } = await context(rep, rep.session.actingContractId);
  const lists = await Promise.all([
    customer.document ? listOrders({ clientCorporateDoc: customer.document }) : Promise.resolve([]),
    buyer?.email ? listOrders({ clientEmail: buyer.email }) : Promise.resolve([]),
  ]);
  // Who placed it, from the order's `tidewalk` custom data (first 20 orders).
  const ids = [...new Set(lists.flat().map((o) => o.orderId))].slice(0, 20);
  const placedBy: Record<string, string | undefined> = {};
  await Promise.all(
    ids.map(async (id) => {
      const o = await getOrder(id).catch(() => null);
      placedBy[id] = o?.customData?.customApps?.find((a) => a.id === "tidewalk")?.fields?.placedBy || undefined;
    }),
  );
  return json({ orders: mapOrders(lists, placedBy) });
});

// POST OrderDraft & { dryRun? } → places the order for the acting customer, or returns the
// exact call list when dryRun is true or ORDER_PLACEMENT_ENABLED is not "true".
export const POST = handler(async (request: Request) => {
  const rep = await requireRep({ revalidate: true });
  const body = await readJson<Partial<OrderDraft> & { dryRun?: unknown }>(request);
  if (typeof body.contractId !== "string" || body.contractId !== rep.session.actingContractId) {
    throw new ApiFailure("forbidden", "The order must be for the customer you are acting for", 403);
  }
  const { customer, buyer, documentType, tradeName } = await context(rep, body.contractId);
  if (!buyer) {
    throw new ApiFailure("forbidden", "This customer has no buyer user with an email in Buyer Portal, so VTEX cannot attach the order to them.", 409);
  }
  const address = customer.addresses.find((a) => a.id === body.addressId);
  if (!address) throw new ApiFailure("forbidden", "Choose one of the customer's ship-to addresses", 400);
  const lines = parseLines(body.lines);

  // Re-price and re-check stock now, with the chosen address.
  const [sim, names] = await Promise.all([
    simulate(lines, { sc: customer.tradePolicy, postalCode: address.postalCode }),
    warehouseNames().catch(() => ({})),
  ]);
  const priced = mapSimulation(lines, sim, names);
  const unavailable = priced.lines.filter((l) => !l.available).map((l) => l.skuId);
  if (unavailable.length) throw new ApiFailure("forbidden", `Not available for this address: SKU ${unavailable.join(", ")}`, 409);

  const input = {
    customer,
    documentType,
    tradeName,
    buyer,
    address,
    lines: priced.lines.map((l) => ({ skuId: l.skuId, quantity: l.quantity, slaId: l.slaId })),
    rep: { name: rep.rep.name, login: rep.rep.login, email: rep.email },
    poNumber: cleanText(body.poNumber, 50),
    note: cleanText(body.note, 300),
  };

  if (body.dryRun === true || !orderPlacementEnabled()) {
    return json({
      payload: {
        ...dryRunPlan({ ...input, valueCents: Math.round(priced.total * 100) }),
        placementEnabled: orderPlacementEnabled(),
        simulation: priced,
      },
    });
  }
  return json({ order: await placeOrder(input) });
});
