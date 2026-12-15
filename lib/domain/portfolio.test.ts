import { describe, expect, it } from "vitest";
import { authorizeContract, portfolioFromScope } from "./portfolio";

describe("portfolioFromScope", () => {
  it("uses the team's contractIds scope when it has ids", () => {
    expect(portfolioFromScope(["c-1", "c-2", "c-1"])).toEqual({ mode: "assigned", contractIds: ["c-1", "c-2"] });
  });
  it("falls back to all contracts when the scope is empty or missing", () => {
    expect(portfolioFromScope([])).toEqual({ mode: "all" });
    expect(portfolioFromScope(undefined)).toEqual({ mode: "all" });
  });
});

describe("authorizeContract", () => {
  const assigned = portfolioFromScope(["c-1"]);
  it("allows a contract in the portfolio", () => {
    expect(authorizeContract(assigned, "c-1", true)).toEqual({ ok: true });
  });
  it("refuses a contract outside the portfolio, even if it exists", () => {
    expect(authorizeContract(assigned, "c-9", true)).toEqual({ ok: false, reason: "not_in_portfolio" });
  });
  it("refuses an unknown contract in 'all' mode", () => {
    expect(authorizeContract({ mode: "all" }, "c-9", false)).toEqual({ ok: false, reason: "unknown_contract" });
    expect(authorizeContract({ mode: "all" }, "c-9", true)).toEqual({ ok: true });
  });
  it("refuses malformed ids", () => {
    expect(authorizeContract(assigned, "c-1 OR id=x", true)).toEqual({ ok: false, reason: "invalid_id" });
    expect(authorizeContract(assigned, 42, true)).toEqual({ ok: false, reason: "invalid_id" });
  });
});
