import "server-only";

import type { Rep } from "../contract";
import { portfolioFromScope, type Portfolio } from "../domain/portfolio";
import { getUnitScopes, getUserUnit, scopeIds } from "../vtex/buyer-portal";
import { getShoppersByUserIds } from "../vtex/master-data";
import { cached } from "./cache";

export const SALES_TEAM = "Sales Team";

export interface RepContext {
  rep: Rep;
  /** From the rep's shopper record; server-side only (written on the order's custom data). */
  email?: string;
  portfolio: Portfolio;
}

export class NotARepError extends Error {
  constructor() {
    super("This app is for sales reps");
  }
}

/**
 * Resolves a signed-in VTEX user as a rep: their org unit must be a "Sales Team"
 * unit (GET /api/organization-units/v1/{userId}/unit). The team's `contractIds`
 * scope is the portfolio. Throws NotARepError otherwise.
 */
export function loadRep(userId: string, login: string): Promise<RepContext> {
  return cached(`rep:${userId}`, 60_000, async () => {
    const unit = await getUserUnit(userId);
    if (!unit || unit.type !== SALES_TEAM) throw new NotARepError();
    const [scopes, shoppers] = await Promise.all([getUnitScopes(unit.id), getShoppersByUserIds([userId]).catch(() => [])]);
    const portfolio = portfolioFromScope(scopeIds(scopes, "contractIds"));
    const shopper = shoppers.find((s) => s.userId === userId);
    const name = [shopper?.firstName, shopper?.lastName].filter(Boolean).join(" ") || login;
    return {
      rep: {
        userId,
        login,
        name,
        teamUnitId: unit.id,
        teamName: unit.name,
        portfolio: portfolio.mode,
      },
      portfolio,
      email: shopper?.email ?? (login.includes("@") ? login : undefined),
    };
  });
}
