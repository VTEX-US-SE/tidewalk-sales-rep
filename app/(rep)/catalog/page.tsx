import type { Metadata } from "next";

import { CatalogView } from "@/components/catalog/CatalogView";

export const metadata: Metadata = { title: "Catalog · Tidewalk Sales Rep" };

export default function CatalogPage() {
  return <CatalogView />;
}
