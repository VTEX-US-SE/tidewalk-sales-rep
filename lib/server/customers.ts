import "server-only";

import type { Customer } from "../contract";
import { mapCustomer } from "../domain/customer";
import { authorizeContract, type Portfolio } from "../domain/portfolio";
import { getUnit, getUnitScopes, getUnitsByScopeValue, getUnitUsers, scopeIds, type OrgUnit } from "../vtex/buyer-portal";
import { getAddress, getContract, getContracts, getShoppersByUserIds, listAllContracts, type ContractDoc } from "../vtex/master-data";
import { cached } from "./cache";

const BUYER_ORG = "Buyer Org";

export class ForbiddenCustomerError extends Error {
  constructor(readonly reason: string) {
    super("This customer is not in your portfolio");
  }
}

/** The rep's customers (contracts), light: no addresses or buyer lookup. */
export async function listCustomers(portfolio: Portfolio): Promise<Customer[]> {
  const contracts: ContractDoc[] =
    portfolio.mode === "assigned" ? await getContracts(portfolio.contractIds) : await listAllContracts();
  const list = await Promise.all(
    contracts.map(async (c) => {
      // City/state for the list: first address of the contract's buyer units (cached).
      const addr = await firstAddress(c.id).catch(() => null);
      return mapCustomer(c, { addresses: addr ? [addr] : [] });
    }),
  );
  return list.sort((a, b) => a.corporateName.localeCompare(b.corporateName));
}

export function filterCustomers(customers: Customer[], q: string | null | undefined): Customer[] {
  const needle = (q ?? "").trim().toLowerCase();
  if (!needle) return customers;
  return customers.filter((c) =>
    [c.corporateName, c.customerClass, c.city, c.state, c.document].some((v) => v?.toLowerCase().includes(needle)),
  );
}

async function buyerUnits(contractId: string): Promise<OrgUnit[]> {
  return cached(`units:${contractId}`, 300_000, async () => {
    const units = (await getUnitsByScopeValue("contractIds", contractId)).filter((u) => u.type === BUYER_ORG);
    // The scope lookup has no path; read each unit for it (root first when sorting by depth).
    return Promise.all(units.map((u) => getUnit(u.id).catch(() => u)));
  });
}

async function unitAddressIds(unitId: string): Promise<string[]> {
  return cached(`unit-addr:${unitId}`, 300_000, async () => scopeIds(await getUnitScopes(unitId), "addresses"));
}

async function firstAddress(contractId: string) {
  for (const u of await buyerUnits(contractId)) {
    const ids = await unitAddressIds(u.id);
    for (const id of ids) {
      const a = await cached(`addr:${id}`, 300_000, () => getAddress(id));
      if (a) return a;
    }
  }
  return null;
}

/**
 * Full customer for the acting session, after the portfolio check:
 * contract (CL) → buyer units with that contract in scope → their `addresses`
 * scope (AD) → users of those units → buyer email from `shopper`.
 */
export async function getAuthorizedCustomer(portfolio: Portfolio, contractId: string): Promise<Customer> {
  return (await getCustomerContext(portfolio, contractId)).customer;
}

/** Server-only extras the order needs (never sent to the browser by the routes). */
export interface CustomerContext {
  customer: Customer;
  buyer: { email: string; firstName?: string; lastName?: string } | null;
  documentType?: string;
  tradeName?: string;
}

export async function getCustomerContext(portfolio: Portfolio, contractId: string): Promise<CustomerContext> {
  const pre = authorizeContract(portfolio, contractId, true);
  if (!pre.ok) throw new ForbiddenCustomerError(pre.reason);
  const contract = await getContract(contractId);
  const decision = authorizeContract(portfolio, contractId, Boolean(contract));
  if (!decision.ok || !contract) throw new ForbiddenCustomerError(decision.ok ? "unknown_contract" : decision.reason);

  const units = await buyerUnits(contractId);
  const addressIds = [...new Set((await Promise.all(units.map((u) => unitAddressIds(u.id)))).flat())];
  const addresses = (await Promise.all(addressIds.map((id) => cached(`addr:${id}`, 300_000, () => getAddress(id))))).filter(
    (a): a is NonNullable<typeof a> => a !== null,
  );

  // Buyer email from the shopper records of the unit users (B2B Buyer Data API).
  // Users of the shallowest unit (the organization root) come first.
  const depth = (u: OrgUnit) => (u.path?.ids ?? "").split("/").length;
  const byDepth = [...units].sort((a, b) => depth(a) - depth(b));
  const usersByUnit = await Promise.all(byDepth.map((u) => getUnitUsers(u.id).catch(() => [])));
  const orderedUserIds = [...new Set(usersByUnit.flat().map((u) => u.userId))];
  const shoppers = await getShoppersByUserIds(orderedUserIds).catch(() => []);
  const buyer = orderedUserIds.map((id) => shoppers.find((s) => s.userId === id && s.email)).find(Boolean);

  const root = byDepth[0];
  return {
    customer: mapCustomer(contract, { addresses, unitId: root?.id, buyerEmail: buyer?.email ?? undefined }),
    buyer: buyer?.email ? { email: buyer.email, firstName: buyer.firstName ?? undefined, lastName: buyer.lastName ?? undefined } : null,
    documentType: contract.documentType ?? undefined,
    tradeName: contract.tradeName ?? undefined,
  };
}
