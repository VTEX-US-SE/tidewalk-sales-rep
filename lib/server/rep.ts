import "server-only";

import type { Rep } from "../contract";
import { isManagerLogin, parseLoginList } from "../domain/access";
import { portfolioFromScope, type Portfolio } from "../domain/portfolio";
import { getUnitScopes, getUnitUsers, getUserUnit, listUnitsByType, scopeIds } from "../vtex/buyer-portal";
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
export function loadRep(userId: string, login: string, opts: { demo?: boolean } = {}): Promise<RepContext> {
  const managers = parseLoginList(process.env.SALES_MANAGER_LOGINS);
  const manager = isManagerLogin(login, managers);
  return cached(`rep:${userId}:${manager ? "m" : "r"}:${opts.demo ? "d" : ""}`, 60_000, async () => {
    const unit = await getUserUnit(userId);
    if (!unit || unit.type !== SALES_TEAM) throw new NotARepError();
    const [scopes, shoppers] = await Promise.all([getUnitScopes(unit.id), getShoppersByUserIds([userId]).catch(() => [])]);
    // Managers (SALES_MANAGER_LOGINS) see every customer whatever their team's scope.
    const portfolio: Portfolio = manager ? { mode: "all" } : portfolioFromScope(scopeIds(scopes, "contractIds"));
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
        role: manager ? "manager" : "rep",
        ...(opts.demo ? { demo: true } : {}),
      },
      portfolio,
      email: shopper?.email ?? (login.includes("@") ? login : undefined),
    };
  });
}

/**
 * Demo sign-in: finds the user with this login among the Sales Team units' users,
 * with the app key (no VTEX ID). Null when no Sales Team user has that login.
 */
export async function findSalesTeamUser(login: string): Promise<{ userId: string; login: string } | null> {
  const needle = login.trim().toLowerCase();
  for (const unit of await listUnitsByType(SALES_TEAM)) {
    const users = await getUnitUsers(unit.id).catch(() => []);
    const hit = users.find((u) => u.login?.toLowerCase() === needle);
    if (hit) return hit;
  }
  return null;
}
