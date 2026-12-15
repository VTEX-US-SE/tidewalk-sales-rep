import type { Metadata } from "next";

import { PageHeader } from "@/components/kit/ui";
import { QuotesList } from "@/components/quote/QuotesList";

export const metadata: Metadata = { title: "Quotes" };

export default function QuotesPage() {
  return (
    <div className="container-store py-6 md:py-8">
      <PageHeader title="Quotes" description="Quotes for the customer you are acting for, including the ones you prepared." />
      <QuotesList />
    </div>
  );
}
