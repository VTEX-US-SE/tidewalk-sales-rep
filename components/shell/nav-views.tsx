import Link from "next/link";

import { BoxIcon, BuildingIcon, CartIcon, QuoteIcon, TruckIcon } from "@/components/kit/icons";

import { NAV_ITEMS, isActive, type NavIcon } from "./nav-items";

const ICONS: Record<NavIcon, typeof BoxIcon> = {
  customers: BuildingIcon,
  catalog: BoxIcon,
  cart: CartIcon,
  orders: TruckIcon,
  quotes: QuoteIcon,
};

/** Pure nav views; pathname null renders no active item (used in the loading skeleton). */

/** Desktop (lg+): green bar under the header, like the storefront's main nav. */
export function TopNavView({ pathname }: { pathname: string | null }) {
  return (
    <nav aria-label="Main" className="hidden h-12 bg-brand text-white lg:block">
      <ul className="container-store flex h-full items-stretch gap-1">
        {NAV_ITEMS.map((item) => {
          const active = pathname !== null && isActive(pathname, item.href);
          const Icon = ICONS[item.icon];
          return (
            <li key={item.href} className="flex">
              <Link
                href={item.href}
                aria-current={active ? "page" : undefined}
                className={`flex min-h-11 items-center gap-2 border-b-2 px-4 text-sm font-medium transition-colors ${
                  active ? "border-amber bg-brand-hover text-white" : "border-transparent text-brand-pale hover:bg-brand-hover hover:text-white"
                }`}
              >
                <Icon size={18} />
                {item.label}
              </Link>
            </li>
          );
        })}
      </ul>
    </nav>
  );
}

/** Tablet and phone (< lg): fixed bottom tab bar, like a tablet sales app. */
export function BottomTabsView({ pathname }: { pathname: string | null }) {
  return (
    <nav
      aria-label="Main"
      className="fixed inset-x-0 bottom-0 z-40 border-t border-line bg-white pb-[env(safe-area-inset-bottom)] lg:hidden"
    >
      <ul className="mx-auto grid h-16 max-w-3xl grid-cols-5">
        {NAV_ITEMS.map((item) => {
          const active = pathname !== null && isActive(pathname, item.href);
          const Icon = ICONS[item.icon];
          return (
            <li key={item.href} className="flex">
              <Link
                href={item.href}
                aria-current={active ? "page" : undefined}
                className={`relative flex min-h-11 flex-1 flex-col items-center justify-center gap-1 text-xs font-medium transition-colors ${
                  active ? "text-brand" : "text-muted hover:text-brand"
                }`}
              >
                {active && <span aria-hidden className="absolute inset-x-6 top-0 h-[3px] rounded-b bg-amber" />}
                <Icon size={22} />
                {item.label}
              </Link>
            </li>
          );
        })}
      </ul>
    </nav>
  );
}
