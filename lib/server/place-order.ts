import "server-only";

import {
  buildOrderPlan,
  clientProfileData,
  customData,
  CUSTOM_APP_ID,
  gatewayPayments,
  openTextFieldValue,
  paymentData,
  shippingData,
  transactionBody,
  type PlanInput,
} from "../domain/order-plan";
import { cookieJar, vtexRequest, type VtexRequest } from "../vtex/http";
import { vtexConfig } from "../vtex/config";
import { getOrder } from "../vtex/oms";
import { ApiFailure } from "./api";

// Runs the plan from lib/domain/order-plan.ts against VTEX with the app key.
// Called only when ORDER_PLACEMENT_ENABLED=true and the request is not a dry run.

interface OrderFormLite {
  orderFormId: string;
  value: number;
  items: { id: string; quantity: number; availability?: string }[];
  shippingData?: { logisticsInfo?: { itemIndex: number; selectedSla?: string | null; slas?: { id: string }[] }[] } | null;
}

interface TransactionResponse {
  orderGroup: string;
  orders?: { orderId: string; transactionData?: { merchantTransactions?: { transactionId: string; merchantName: string }[] } }[];
  // Checkout answers the transaction call with an orderForm-like body: the
  // merchant transactions sit at the top level and the order id comes later.
  merchantTransactions?: { transactionId: string; merchantName: string }[];
}

export async function placeOrder(input: Omit<PlanInput, "valueCents">): Promise<{ orderId: string; status: string }> {
  const sc = input.customer.tradePolicy;
  let cookie = "";
  const call = async <T>(req: Omit<VtexRequest, "auth">): Promise<T> => {
    const res = await vtexRequest<T>({ ...req, auth: { kind: "appKey" }, cookie: cookie || undefined, timeoutMs: 30000 });
    cookie = cookieJar(res.setCookies, cookie);
    return res.data;
  };
  const of = (id: string) => `/api/checkout/pub/orderForm/${encodeURIComponent(id)}`;

  // 1-2. New cart in the contract's trade policy, then items.
  const created = await call<OrderFormLite>({ path: "/api/checkout/pub/orderForm", query: { forceNewCart: "true", sc } });
  const id = created.orderFormId;
  if (!/^[a-f0-9]{32}$/i.test(id ?? "")) throw new ApiFailure("vtex", "VTEX did not return a cart", 502);
  let form = await call<OrderFormLite>({
    method: "POST",
    path: `${of(id)}/items`,
    query: { sc },
    body: { orderItems: input.lines.map((l) => ({ id: l.skuId, quantity: l.quantity, seller: "1" })) },
  });

  // 3. Customer profile.
  await call({ method: "POST", path: `${of(id)}/attachments/clientProfileData`, body: clientProfileData(input) });

  // 4. Address, then SLA per orderForm item (indexes re-read from the cart, matched by SKU).
  const slaBySku = new Map(input.lines.map((l) => [l.skuId, l.slaId]));
  const receiver = [input.buyer.firstName, input.buyer.lastName].filter(Boolean).join(" ") || input.customer.corporateName;
  form = await call<OrderFormLite>({
    method: "POST",
    path: `${of(id)}/attachments/shippingData`,
    body: shippingData(input.address, receiver, form.items.map((it, itemIndex) => ({ itemIndex, slaId: slaBySku.get(it.id) }))),
  });
  const missing = (form.shippingData?.logisticsInfo ?? []).filter((l) => !l.selectedSla);
  if (form.items.some((it) => it.availability && it.availability !== "available") || missing.length) {
    throw new ApiFailure("vtex", "Some items cannot ship to this address. Review the order and try again.", 409);
  }

  // 5-6. Who placed it, and the PO.
  await call({ method: "POST", path: `${of(id)}/attachments/openTextField`, body: { value: openTextFieldValue(input) } });
  await call({ method: "PUT", path: `${of(id)}/customData/${CUSTOM_APP_ID}`, body: customData(input) });

  // 7. Promissory for the cart's own total.
  form = await call<OrderFormLite>({ method: "POST", path: `${of(id)}/attachments/paymentData`, body: paymentData(form.value) });
  const value = form.value;

  // 8-10. Place, pay, process: within 5 minutes.
  const tx = await call<TransactionResponse>({ method: "POST", path: `${of(id)}/transaction`, body: transactionBody(id, value) });
  const order = tx.orders?.[0];
  const merchant = order?.transactionData?.merchantTransactions?.[0] ?? tx.merchantTransactions?.[0];
  if (!merchant || !tx.orderGroup) throw new ApiFailure("vtex", "VTEX did not confirm the order", 502);
  await call({
    base: "payments",
    method: "POST",
    path: `/api/pub/transactions/${encodeURIComponent(merchant.transactionId)}/payments`,
    query: { orderId: tx.orderGroup },
    body: gatewayPayments(value, merchant.transactionId, merchant.merchantName || vtexConfig().account),
  });
  await call({ method: "POST", path: `/api/checkout/pub/gatewayCallback/${encodeURIComponent(tx.orderGroup)}` });

  const orderId = order?.orderId ?? `${tx.orderGroup}-01`;
  const status = await getOrder(orderId).then((o) => o.status).catch(() => "order-created");
  return { orderId, status };
}

/** Dry run: the exact calls, with the value estimated by the simulation. No VTEX call. */
export function dryRunPlan(input: PlanInput) {
  return {
    dryRun: true,
    note: "No call was made to VTEX. Placeholders in {braces} are filled from VTEX responses at placement; item indexes and the value are re-read from the cart.",
    steps: buildOrderPlan(input),
  };
}
