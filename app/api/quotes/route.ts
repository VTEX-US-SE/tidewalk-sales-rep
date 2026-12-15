import type { QuoteDraft } from "@/lib/contract";
import { cleanText } from "@/lib/domain/order-plan";
import { authorizeQuoteDraft, buildQuotePlan, mapQuoteSummary, ownQuotes, type QuotePlanInput } from "@/lib/domain/quotes";
import { ApiFailure, handler, json, readJson, requireActingCustomer, requireRep } from "@/lib/server/api";
import { parseLines } from "@/lib/server/validate";
import { orderPlacementEnabled } from "@/lib/vtex/config";
import { addComment, createQuote, listQuotes } from "@/lib/vtex/quotes";

// GET → the acting customer's quotes (Quotes API list, filtered by customerId = contract id).
export const GET = handler(async () => {
  const customer = await requireActingCustomer(await requireRep());
  const res = await listQuotes(customer.contractId);
  const quotes = ownQuotes(res?.items, customer.contractId)
    .map(mapQuoteSummary)
    .sort((a, b) => b.createdAt.localeCompare(a.createdAt));
  return json({ quotes });
});

// POST QuoteDraft & { dryRun? } → creates a Draft quote for the acting customer from the cart
// lines and comments who prepared it. Dry run (the exact calls, no VTEX write) when dryRun is
// true or ORDER_PLACEMENT_ENABLED is not "true".
export const POST = handler(async (request: Request) => {
  const rep = await requireRep({ revalidate: true });
  const body = await readJson<Partial<QuoteDraft> & { dryRun?: unknown }>(request);
  const gate = authorizeQuoteDraft(rep.portfolio, rep.session.actingContractId, body.contractId);
  if (!gate.ok) throw new ApiFailure("forbidden", "The quote must be for a customer in your portfolio that you are acting for", 403);
  const customer = await requireActingCustomer(rep);
  const lines = parseLines(body.lines);
  const address = body.addressId ? customer.addresses.find((a) => a.id === body.addressId) : undefined;
  if (body.addressId && !address) throw new ApiFailure("forbidden", "Choose one of the customer's ship-to addresses", 400);

  const input: QuotePlanInput = {
    customer,
    lines,
    rep: { userId: rep.rep.userId, name: rep.rep.name, login: rep.rep.login, email: rep.email },
    postalCode: address?.postalCode,
    label: cleanText(body.label, 200),
    note: typeof body.note === "string" ? body.note : undefined,
    today: new Date(),
  };
  const [create, comment] = buildQuotePlan(input);

  if (body.dryRun === true || !orderPlacementEnabled()) {
    return json({
      payload: {
        dryRun: true,
        placementEnabled: orderPlacementEnabled(),
        note: "No call was made to VTEX. Calls run with the app key's admin token (Quotes API, Admin role). {quoteId} comes from step 1.",
        steps: [create, comment],
      },
    });
  }

  const quote = await createQuote(create.body);
  // The quote exists even if the comment fails; the rep is also on the quote's custom data.
  await addComment(quote.id, comment.body as { content: string; visibility: "Public" }).catch(() => undefined);
  return json({ quote: { id: quote.id } });
});
