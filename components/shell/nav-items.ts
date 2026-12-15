export const NAV_ITEMS = [
  { href: "/customers", label: "Customers", icon: "customers" },
  { href: "/catalog", label: "Catalog", icon: "catalog" },
  { href: "/cart", label: "Cart", icon: "cart" },
  { href: "/orders", label: "Orders", icon: "orders" },
  { href: "/quotes", label: "Quotes", icon: "quotes" },
] as const;

export type NavIcon = (typeof NAV_ITEMS)[number]["icon"];

export function isActive(pathname: string, href: string) {
  if (href === "/catalog") return pathname.startsWith("/catalog") || pathname.startsWith("/products");
  return pathname === href || pathname.startsWith(`${href}/`);
}
