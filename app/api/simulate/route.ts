import { ApiFailure, handler, json, readJson, requireActingCustomer, requireRep } from "@/lib/server/api";
import { mapSimulation } from "@/lib/domain/simulation";
import { parseLines } from "@/lib/server/validate";
import { simulate } from "@/lib/vtex/checkout";
import { warehouseNames } from "@/lib/vtex/logistics";

// POST { lines, addressId? } → live price, availability and shipping DC from
// orderForms/simulation with the customer's sc and ship-to ZIP. Read-only: no cart is created.
export const POST = handler(async (request: Request) => {
  const customer = await requireActingCustomer(await requireRep());
  const body = await readJson<{ lines?: unknown; addressId?: unknown }>(request);
  const lines = parseLines(body.lines);
  const address =
    typeof body.addressId === "string" ? customer.addresses.find((a) => a.id === body.addressId) : customer.addresses[0];
  if (typeof body.addressId === "string" && !address) throw new ApiFailure("forbidden", "Unknown ship-to address for this customer", 400);
  const [sim, names] = await Promise.all([
    simulate(lines, { sc: customer.tradePolicy, postalCode: address?.postalCode }),
    warehouseNames().catch(() => ({})),
  ]);
  return json({ simulation: mapSimulation(lines, sim, names) });
});
