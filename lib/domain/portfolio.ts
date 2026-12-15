// Which customers a rep may see and order for. Pure, unit-tested.
//
// Rule (Sales Operations / Sales Team Management docs): contracts associated with a
// Sales Team unit (its `contractIds` scope) scope what the team's associates see.
// With no association, reps see all contracts.
// VTEX does not enforce this on order placement, so the app checks it on every
// customer read and before any order.

export type Portfolio = { mode: "assigned"; contractIds: string[] } | { mode: "all" };

export function portfolioFromScope(contractIds: string[] | null | undefined): Portfolio {
  const ids = [...new Set((contractIds ?? []).filter((id) => typeof id === "string" && id.trim()))];
  return ids.length ? { mode: "assigned", contractIds: ids } : { mode: "all" };
}

export type PortfolioDecision = { ok: true } | { ok: false; reason: "not_in_portfolio" | "unknown_contract" | "invalid_id" };

const CONTRACT_ID = /^[A-Za-z0-9-]{1,64}$/;

/**
 * May the rep act for `contractId`?
 * `contractExists` says whether the id is a real B2B contract (checked against
 * Master Data by the caller); in "all" mode that is the only gate.
 */
export function authorizeContract(portfolio: Portfolio, contractId: unknown, contractExists: boolean): PortfolioDecision {
  if (typeof contractId !== "string" || !CONTRACT_ID.test(contractId)) return { ok: false, reason: "invalid_id" };
  if (portfolio.mode === "assigned" && !portfolio.contractIds.includes(contractId)) return { ok: false, reason: "not_in_portfolio" };
  if (!contractExists) return { ok: false, reason: "unknown_contract" };
  return { ok: true };
}
