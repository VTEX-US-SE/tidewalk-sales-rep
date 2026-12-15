import { handler, json, requireRep } from "@/lib/server/api";
import { filterCustomers, listCustomers } from "@/lib/server/customers";

// GET ?q= → the rep's customers. Portfolio = contracts in the Sales Team unit's
// `contractIds` scope; when the scope is empty, all contracts (rep.portfolio === "all").
export const GET = handler(async (request: Request) => {
  const { portfolio } = await requireRep();
  const q = new URL(request.url).searchParams.get("q");
  return json({ customers: filterCustomers(await listCustomers(portfolio), q) });
});
