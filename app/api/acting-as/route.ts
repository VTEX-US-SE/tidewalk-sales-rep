import { ApiFailure, handler, json, readJson, requireActingCustomer, requireRep } from "@/lib/server/api";
import { ForbiddenCustomerError, getAuthorizedCustomer } from "@/lib/server/customers";
import { writeSession } from "@/lib/server/session";

// GET → { customer } for the current acting session (re-authorized), or null.
export const GET = handler(async () => {
  const rep = await requireRep();
  if (!rep.session.actingContractId) return json({ customer: null });
  return json({ customer: await requireActingCustomer(rep) });
});

// POST { contractId } starts acting for a customer in the portfolio; { contractId: null } stops.
export const POST = handler(async (request: Request) => {
  const rep = await requireRep();
  const body = await readJson<{ contractId?: unknown }>(request);
  if (body.contractId === null) {
    await writeSession({ ...rep.session, actingContractId: null });
    return json({ customer: null });
  }
  if (typeof body.contractId !== "string") throw new ApiFailure("forbidden", "contractId is required", 400);
  let customer;
  try {
    customer = await getAuthorizedCustomer(rep.portfolio, body.contractId);
  } catch (err) {
    if (err instanceof ForbiddenCustomerError) throw new ApiFailure("forbidden", err.message, 403);
    throw err;
  }
  await writeSession({ ...rep.session, actingContractId: customer.contractId });
  return json({ customer });
});
