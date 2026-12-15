import { repComment } from "@/lib/domain/quotes";
import { ApiFailure, handler, json, readJson, requireActingCustomer, requireRep } from "@/lib/server/api";
import { loadOwnQuote, quoteDetail } from "@/lib/server/quotes";
import { orderPlacementEnabled } from "@/lib/vtex/config";
import { addComment, submitQuote } from "@/lib/vtex/quotes";

type Ctx = { params: Promise<{ id: string }> };

// GET → one quote of the acting customer, with lines, comments and versions.
export const GET = handler(async (_request: Request, ctx: Ctx) => {
  const customer = await requireActingCustomer(await requireRep());
  const { id } = await ctx.params;
  const quote = await loadOwnQuote(id, customer.contractId);
  return json({ quote: await quoteDetail(quote, customer) });
});

// POST { action: "submit" | "comment", content?, dryRun? } → the action, if the status allows it.
// Dry run when dryRun is true or ORDER_PLACEMENT_ENABLED is not "true".
export const POST = handler(async (request: Request, ctx: Ctx) => {
  const rep = await requireRep({ revalidate: true });
  const customer = await requireActingCustomer(rep);
  const { id } = await ctx.params;
  const body = await readJson<{ action?: unknown; content?: unknown; dryRun?: unknown }>(request);
  const quote = await loadOwnQuote(id, customer.contractId);
  const detail = await quoteDetail(quote, customer);

  let step: { name: string; method: "POST"; path: string; body?: unknown };
  if (body.action === "submit") {
    if (!detail.actions.submit) throw new ApiFailure("forbidden", "Only a Draft quote created in this app can be submitted", 409);
    step = { name: "Submit the quote for review", method: "POST", path: `/api/quoting/quotes/${quote.id}/actions/submit` };
  } else if (body.action === "comment") {
    if (!detail.actions.comment) throw new ApiFailure("forbidden", "This quote no longer accepts comments", 409);
    const comment = repComment(rep.rep, typeof body.content === "string" ? body.content : "");
    if (!comment) throw new ApiFailure("forbidden", "Write a comment first", 400);
    step = { name: "Add a comment", method: "POST", path: `/api/quoting/quotes/${quote.id}/comments`, body: comment };
  } else {
    throw new ApiFailure("forbidden", "Unknown action", 400);
  }

  if (body.dryRun === true || !orderPlacementEnabled()) {
    return json({
      payload: {
        dryRun: true,
        placementEnabled: orderPlacementEnabled(),
        note: "No call was made to VTEX. Calls run with the app key's admin token (Quotes API, Admin role).",
        steps: [step],
      },
    });
  }

  if (body.action === "submit") await submitQuote(quote.id);
  else await addComment(quote.id, step.body as { content: string; visibility: "Public" });
  return json({ quote: await quoteDetail((await loadOwnQuote(quote.id, customer.contractId)), customer) });
});
