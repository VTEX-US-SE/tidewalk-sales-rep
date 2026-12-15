import { ApiFailure, handler, json, requireActingCustomer, requireRep } from "@/lib/server/api";
import { mapDetail } from "@/lib/domain/catalog";
import { getProductById, productIdForSlug } from "@/lib/vtex/search";

// GET → one product (slug = linkText, or a numeric product id) in the acting customer's trade policy.
export const GET = handler(async (_request: Request, ctx: { params: Promise<{ slug: string }> }) => {
  const customer = await requireActingCustomer(await requireRep());
  const { slug } = await ctx.params;
  const productId = await productIdForSlug(slug, customer.tradePolicy);
  const product = productId ? await getProductById(productId, customer.tradePolicy) : null;
  if (!product) throw new ApiFailure("not_found", "This product is not available for this customer", 404);
  return json({ product: mapDetail(product) });
});
