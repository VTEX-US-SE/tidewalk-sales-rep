import { handler, json, requireActingCustomer, requireRep } from "@/lib/server/api";
import { mapSummary } from "@/lib/domain/catalog";
import { searchProducts } from "@/lib/vtex/search";

// GET ?q=&page= → products sold in the acting customer's trade policy (contract `tradePolicy` = sc).
export const GET = handler(async (request: Request) => {
  const customer = await requireActingCustomer(await requireRep());
  const params = new URL(request.url).searchParams;
  const q = (params.get("q") ?? "").slice(0, 100);
  const page = Math.min(Math.max(Number(params.get("page")) || 1, 1), 50);
  const { products, total } = await searchProducts({ sc: customer.tradePolicy, query: q, page, count: 24 });
  return json({ products: products.map(mapSummary), total });
});
