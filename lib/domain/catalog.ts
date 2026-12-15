import type { ProductDetail, ProductSummary, Sku } from "../contract";

// Intelligent Search product → app shapes. Pure, unit-tested.

export interface IsItem {
  itemId: string;
  name?: string;
  variations?: { name: string; values: string[] }[];
  images?: { imageUrl: string }[];
  sellers?: { sellerId?: string; commertialOffer?: { Price?: number; ListPrice?: number; AvailableQuantity?: number } }[];
}

export interface IsProduct {
  productId: string;
  productName: string;
  linkText: string;
  brand?: string;
  description?: string;
  properties?: { name: string; values: string[] }[];
  items: IsItem[];
}

/** Drops the catalog's leftover "Buy online at …" sentence (and the empty <p> it leaves). */
export function cleanDescription(html: string | undefined | null): string {
  return (html ?? "")
    .replace(/Buy online at [^<]*?(?:\.(?=\s|<|$)|(?=<)|$)/gi, "")
    .replace(/<p>\s*<\/p>/gi, "")
    .replace(/\s{2,}/g, " ")
    .trim();
}

const NAMED: [RegExp, string][] = [
  [/black|graphite|smoke/i, "#1f1f1f"],
  [/white|ice/i, "#f4f4f2"],
  [/navy|marine|indigo/i, "#1f2f5c"],
  [/blue|turquoise|water/i, "#3d7fc1"],
  [/green|olive|lime|matcha/i, "#6f8f3d"],
  [/pink|rose|blossom|macaron/i, "#e7a4b4"],
  [/red|ruby/i, "#c23a32"],
  [/coral|peach/i, "#ee8a6f"],
  [/orange|citrus|sunset|rust/i, "#e07a2e"],
  [/yellow|golden|gold/i, "#f0c94a"],
  [/purple|lilac|lavender/i, "#8b6bb8"],
  [/brown|clay|canyon/i, "#7b4f35"],
  [/beige|oat|sand|stone/i, "#d9cbb3"],
  [/gray|grey|steel/i, "#9a9ea3"],
];

/** CSS color for a color name; undefined when unknown (the UI shows the swatch image or a neutral). */
export function colorHex(name: string): string | undefined {
  return NAMED.find(([re]) => re.test(name))?.[1];
}

const LETTERS = ["XXS", "XS", "S", "M", "L", "XL", "XXL", "XXXL"];

/** Sort key for size labels: kids (C), youth (Y), adult W/M numbers, then letter sizes. */
export function sizeRank(label: string): number {
  const s = label.toUpperCase().replace(/^US\s*/, "").trim();
  const letter = LETTERS.indexOf(s);
  if (letter >= 0) return 1000 + letter;
  const c = s.match(/^(\d+(?:\.\d+)?)C/);
  if (c) return 100 + Number(c[1]);
  const y = s.match(/^(\d+(?:\.\d+)?)Y/);
  if (y) return 200 + Number(y[1]);
  const n = s.match(/(\d+(?:\.\d+)?)/);
  return n ? 300 + Number(n[1]) : 2000;
}

export function sortSizes(labels: string[]): string[] {
  return [...new Set(labels)].sort((a, b) => sizeRank(a) - sizeRank(b) || a.localeCompare(b));
}

const variation = (it: IsItem, name: string) =>
  it.variations?.find((v) => v.name.toLowerCase() === name.toLowerCase())?.values?.[0] ?? "";

const offer = (it: IsItem) => it.sellers?.[0]?.commertialOffer ?? {};

export function mapSummary(p: IsProduct): ProductSummary {
  const items = p.items ?? [];
  const images = [...new Set(items.flatMap((i) => (i.images ?? []).map((im) => im.imageUrl)))];
  const prices = items.map(offer).filter((o) => (o.Price ?? 0) > 0);
  const colorNames = [...new Set(items.map((i) => variation(i, "Color")).filter(Boolean))];
  return {
    productId: p.productId,
    slug: p.linkText,
    name: p.productName,
    brand: p.brand ?? "",
    image: images[0],
    images,
    priceFrom: prices.length ? Math.min(...prices.map((o) => o.Price!)) : undefined,
    listPriceFrom: prices.length ? Math.min(...prices.map((o) => o.ListPrice || o.Price!)) : undefined,
    colors: colorNames.map((name) => ({
      name,
      hex: colorHex(name),
      image: items.find((i) => variation(i, "Color") === name)?.images?.[0]?.imageUrl,
    })),
  };
}

export function mapDetail(p: IsProduct): ProductDetail {
  const skus: Sku[] = (p.items ?? []).map((it) => ({
    skuId: it.itemId,
    color: variation(it, "Color") || "Default",
    size: variation(it, "Size") || "One Size",
    image: it.images?.[0]?.imageUrl,
    available: (offer(it).AvailableQuantity ?? 0) > 0,
  }));
  const order = sortSizes(skus.map((s) => s.size));
  skus.sort((a, b) => a.color.localeCompare(b.color) || order.indexOf(a.size) - order.indexOf(b.size));
  return {
    ...mapSummary(p),
    description: cleanDescription(p.description),
    casePack: p.properties?.find((x) => /case\s*pack/i.test(x.name))?.values?.[0],
    skus,
  };
}
