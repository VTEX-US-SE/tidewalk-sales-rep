"use client";

import { usePathname } from "next/navigation";

import { BottomTabsView, TopNavView } from "./nav-views";

export function TopNav() {
  return <TopNavView pathname={usePathname()} />;
}

export function BottomTabs() {
  return <BottomTabsView pathname={usePathname()} />;
}
