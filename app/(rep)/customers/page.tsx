import type { Metadata } from "next";
import { Suspense } from "react";

import { PageHeader } from "@/components/kit/ui";
import { CustomerSearch } from "@/components/shell/CustomerSearch";
import { getMe } from "@/components/shell/server";

export const metadata: Metadata = { title: "Customers" };

async function PortfolioNote() {
  const me = await getMe();
  if (me.status !== "ok") return null;
  return me.data.portfolio === "all" ? (
    <p className="mb-4 inline-flex rounded-full bg-panel px-3 py-1 text-xs font-medium text-body">All customers (no portfolio assigned)</p>
  ) : (
    <p className="mb-4 inline-flex rounded-full bg-brand-tint px-3 py-1 text-xs font-medium text-brand">Your portfolio · {me.data.teamName}</p>
  );
}

export default function CustomersPage() {
  return (
    <div className="container-store py-6 md:py-8">
      <PageHeader eyebrow="Sales Rep" title="Customers" description="Pick a customer to order on their behalf." />
      <Suspense fallback={null}>
        <PortfolioNote />
      </Suspense>
      <CustomerSearch />
    </div>
  );
}
