import { mapDetail } from "@/lib/domain/catalog";
import { authorizeOrder, isOrderId, mapOrderDetail, type CatalogSku } from "@/lib/domain/order-detail";
import { ApiFailure, handler, json, requireRep } from "@/lib/server/api";
import { ForbiddenCustomerError, getCustomerContext } from "@/lib/server/customers";
import { VtexHttpError } from "@/lib/vtex/http";
import { warehouseNames } from "@/lib/vtex/logistics";
import { getOrder, listOrders } from "@/lib/vtex/oms";
import { getProductById } from "@/lib/vtex/search";

const NOT_FOUND = "We couldn't find this order for the customer you are acting for.";

// GET → one order of the acting customer (OMS GET /api/oms/pvt/orders/{orderId}).
// Authorized in two steps: the acting contract must be in the rep's portfolio, and OMS must list
// the order under that customer's corporate document or buyer email (`q={orderId}`), the same
// filters as the orders list. Anything else answers 404, so the route never confirms that an
// order of another customer exists.
export const GET = handler(async (_request: Request, ctx: { params: Promise<{ orderId: string }> }) => {
  const { orderId } = await ctx.params;
  if (!isOrderId(orderId)) throw new ApiFailure("not_found", NOT_FOUND, 404);

  const rep = await requireRep();
  const contractId = rep.session.actingContractId;
  if (!contractId) throw new ApiFailure("forbidden", "Pick a customer first", 409);
  let context;
  try {
    context = await getCustomerContext(rep.portfolio, contractId);
  } catch (err) {
    if (err instanceof ForbiddenCustomerError) throw new ApiFailure("forbidden", err.message, 403);
    throw err;
  }
  const { customer, buyer } = context;

  const listed = await Promise.all([
    customer.document ? listOrders({ q: orderId, clientCorporateDoc: customer.document }, 10) : Promise.resolve([]),
    buyer?.email ? listOrders({ q: orderId, clientEmail: buyer.email }, 10) : Promise.resolve([]),
  ]);
  const access = authorizeOrder(rep.portfolio, customer.contractId, orderId, listed);
  if (!access.ok) {
    if (access.reason === "not_in_portfolio" || access.reason === "unknown_contract") throw new ApiFailure("forbidden", "This customer is not in your portfolio", 403);
    throw new ApiFailure("not_found", NOT_FOUND, 404);
  }

  const [order, names] = await Promise.all([
    getOrder(orderId).catch((err) => {
      if (err instanceof VtexHttpError && err.status === 404) throw new ApiFailure("not_found", NOT_FOUND, 404);
      throw err;
    }),
    warehouseNames().catch(() => ({})),
  ]);

  // Color, size and image from the catalog in the customer's trade policy: the same values the
  // cart holds, so Reorder adds lines identical to the ones added from the catalog.
  const productIds = [...new Set((order.items ?? []).map((it) => it.productId).filter(Boolean))];
  const products = await Promise.all(productIds.map((id) => getProductById(id, customer.tradePolicy).catch(() => null)));
  const skus = new Map<string, CatalogSku>();
  for (const p of products) {
    if (!p) continue;
    const detail = mapDetail(p);
    for (const s of detail.skus) skus.set(s.skuId, { productName: detail.name, color: s.color, size: s.size, image: s.image });
  }

  return json({ order: mapOrderDetail(order, { contractId: customer.contractId, names, skus }) });
});
