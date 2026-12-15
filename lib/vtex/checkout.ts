import "server-only";

import type { SimResponse } from "../domain/simulation";
import { vtexConfig } from "./config";
import { vtexRequest } from "./http";

// Checkout API simulation (read-only POST, no cart is created):
//   POST /api/checkout/pub/orderForms/simulation?sc={sc}
// Doc: https://developers.vtex.com/docs/api-reference/checkout-api#post-/api/checkout/pub/orderForms/simulation
export async function simulate(lines: { skuId: string; quantity: number }[], opts: { sc: string; postalCode?: string }): Promise<SimResponse> {
  const { country } = vtexConfig();
  const res = await vtexRequest<SimResponse>({
    method: "POST",
    path: "/api/checkout/pub/orderForms/simulation",
    query: { sc: opts.sc },
    body: {
      items: lines.map((l) => ({ id: l.skuId, quantity: l.quantity, seller: "1" })),
      ...(opts.postalCode ? { postalCode: opts.postalCode, country } : {}),
    },
    auth: { kind: "appKey" },
  });
  return res.data ?? {};
}
