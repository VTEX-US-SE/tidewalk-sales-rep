import { describe, expect, it } from "vitest";

import { portfolioFromScope } from "./portfolio";
import {
  attributionComment,
  authorizeQuote,
  authorizeQuoteDraft,
  buildQuotePlan,
  cleanNote,
  createQuoteBody,
  mapQuoteLines,
  mapQuoteSummary,
  ownQuotes,
  quoteActions,
  quoteCreatedByRep,
  repComment,
  type QuotePlanInput,
} from "./quotes";

const ID = "3f2b8c1e-9a4d-4e2f-8b7a-1c2d3e4f5a6b";

const input: QuotePlanInput = {
  customer: { contractId: "c-1", corporateName: "Pine Valley Grocers" },
  lines: [
    { skuId: "101", quantity: 24 },
    { skuId: "102", quantity: 12 },
  ],
  rep: { userId: "u-rep", name: "Dana Ortiz", login: "dortiz", email: "dana@example.com" },
  postalCode: "80202",
  note: "Needs pricing for Q1 reorder.",
  today: new Date("2026-12-15T12:00:00Z"),
};

describe("createQuoteBody", () => {
  it("sends only id, seller and quantity per item, and the contract as the customer", () => {
    const body = createQuoteBody(input);
    expect(body.origin).toBe("SalesApp");
    expect(body.negotiation.items).toEqual([
      { id: "101", seller: "1", quantity: 24 },
      { id: "102", seller: "1", quantity: 12 },
    ]);
    expect(body.negotiation.customer).toEqual({ id: "c-1" });
    expect(body.negotiation.serviceLocation).toEqual({ type: "Remote", postalCode: "80202" });
  });

  it("defaults the label to the customer and a US date", () => {
    expect(createQuoteBody(input).label).toBe("Pine Valley Grocers · 12/15/2026");
    expect(createQuoteBody({ ...input, label: "  Spring <b>reset</b> " }).label).toBe("Spring b reset /b");
  });

  it("records the rep in the tidewalk custom app as a serialized string", () => {
    const raw = createQuoteBody(input).negotiation.customData.customApps.tidewalk;
    expect(typeof raw).toBe("string");
    expect(JSON.parse(raw)).toEqual({ placedBy: "Dana Ortiz (dortiz)", repUserId: "u-rep", repEmail: "dana@example.com" });
    expect(quoteCreatedByRep({ tidewalk: raw })).toBe("Dana Ortiz (dortiz)");
  });

  it("never sends buyer-forbidden or owner fields", () => {
    const body = createQuoteBody(input) as Record<string, unknown>;
    expect(body).not.toHaveProperty("owner");
    expect(body).not.toHaveProperty("ownerRole");
    expect(body).not.toHaveProperty("participants");
    expect(JSON.stringify(body)).not.toContain("adjustments");
  });

  it("omits serviceLocation without a ZIP", () => {
    expect(createQuoteBody({ ...input, postalCode: undefined }).negotiation).not.toHaveProperty("serviceLocation");
  });
});

describe("buildQuotePlan", () => {
  it("creates, then comments who prepared it with the note", () => {
    const [create, comment] = buildQuotePlan(input);
    expect(create.path).toBe("/api/quoting/quotes");
    expect(comment.path).toBe("/api/quoting/quotes/{quoteId}/comments");
    expect(comment.body).toEqual({
      visibility: "Public",
      content: "Prepared by Dana Ortiz (dortiz) for Pine Valley Grocers via Tidewalk Sales Rep.\n\nNeeds pricing for Q1 reorder.",
    });
  });

  it("keeps the comment under the documented 4,000 characters", () => {
    expect(attributionComment({ ...input, note: "x".repeat(9000) }).content.length).toBeLessThanOrEqual(4000);
  });
});

describe("comments", () => {
  it("signs a rep comment and refuses an empty one", () => {
    expect(repComment(input.rep, " Can we do 5% off? ")?.content).toBe("Can we do 5% off?\n\n— Dana Ortiz (dortiz)");
    expect(repComment(input.rep, "  \n ")).toBeNull();
  });
  it("keeps line breaks but strips markup characters", () => {
    expect(cleanNote("a\r\nb <script>\n\n\n\nc")).toBe("a\nb script \n\nc");
  });
});

describe("authorizeQuote", () => {
  const quote = { negotiation: { customer: { id: "c-1" } } };
  it("allows a quote of the acting contract", () => {
    expect(authorizeQuote(ID, quote, "c-1")).toEqual({ ok: true });
  });
  it("answers not_found for another customer's quote and for a missing one", () => {
    expect(authorizeQuote(ID, quote, "c-2")).toEqual({ ok: false, reason: "not_found" });
    expect(authorizeQuote(ID, null, "c-1")).toEqual({ ok: false, reason: "not_found" });
    expect(authorizeQuote(ID, { negotiation: {} }, "c-1")).toEqual({ ok: false, reason: "not_found" });
  });
  it("refuses malformed ids", () => {
    expect(authorizeQuote("../comments", quote, "c-1")).toEqual({ ok: false, reason: "invalid_id" });
  });
});

describe("authorizeQuoteDraft", () => {
  const assigned = portfolioFromScope(["c-1"]);
  it("allows the acting contract when it is in the portfolio", () => {
    expect(authorizeQuoteDraft(assigned, "c-1", "c-1")).toEqual({ ok: true });
  });
  it("refuses a contract other than the acting one", () => {
    expect(authorizeQuoteDraft(assigned, "c-1", "c-9")).toEqual({ ok: false, reason: "not_acting_customer" });
    expect(authorizeQuoteDraft(assigned, null, "c-1")).toEqual({ ok: false, reason: "not_acting_customer" });
  });
  it("refuses an acting contract that left the portfolio", () => {
    expect(authorizeQuoteDraft(assigned, "c-9", "c-9")).toEqual({ ok: false, reason: "not_in_portfolio" });
  });
});

describe("ownQuotes", () => {
  it("drops quotes of other customers and quotes with no customer", () => {
    const list = [{ id: "a", customerId: "c-1" }, { id: "b", customerId: "c-2" }, { id: "c" }];
    expect(ownQuotes(list, "c-1").map((q) => q.id)).toEqual(["a"]);
  });
});

describe("quoteActions", () => {
  it("submits only a Draft created by this app, with items", () => {
    expect(quoteActions({ status: "Draft", createdBy: "app", itemCount: 2 }, "app").submit).toBe(true);
    expect(quoteActions({ status: "Draft", createdBy: "buyer", itemCount: 2 }, "app").submit).toBe(false);
    expect(quoteActions({ status: "Requested", createdBy: "app", itemCount: 2 }, "app").submit).toBe(false);
    expect(quoteActions({ status: "Draft", createdBy: "app", itemCount: 0 }, "app").submit).toBe(false);
  });
  it("follows the documented comment and convert rules", () => {
    expect(quoteActions({ status: "Declined", itemCount: 1 }, "app")).toEqual({ comment: false, submit: false, toCart: false });
    expect(quoteActions({ status: "ConvertedToCart", itemCount: 1 }, "app")).toEqual({ comment: false, submit: false, toCart: false });
    expect(quoteActions({ status: "Expired", itemCount: 1 }, "app")).toEqual({ comment: true, submit: false, toCart: false });
    expect(quoteActions({ status: "Reviewed", itemCount: 1 }, "app")).toEqual({ comment: true, submit: false, toCart: true });
  });
});

describe("mappers", () => {
  it("keeps decimal USD amounts and the version", () => {
    const s = mapQuoteSummary({ id: ID, status: "Requested", origin: "SalesApp", createdAt: "2026-12-15T12:00:00Z", amount: 1234.5, totalQuantity: 36, latestVersionNumber: 1 });
    expect(s).toMatchObject({ total: 1234.5, units: 36, version: 1, statusLabel: "Submitted", fromSalesApp: true });
  });
  it("derives the unit price from the line charge and fills catalog data", () => {
    const [line] = mapQuoteLines(
      [{ id: "101", seller: "1", quantity: 10, productId: "9", name: "Tee", charge: { value: { amount: 90, basis: { unitPrice: 10 } } } }],
      new Map([["101", { color: "Navy", size: "M", name: "Classic Tee" }]]),
    );
    expect(line).toMatchObject({ unitPrice: 9, listPrice: 10, total: 90, color: "Navy", size: "M", name: "Classic Tee" });
  });
});
