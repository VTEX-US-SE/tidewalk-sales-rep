import type { Metadata } from "next";
import Link from "next/link";
import { Suspense } from "react";

import { PageHeader, Skeleton } from "@/components/kit/ui";
import { QuoteView } from "@/components/quote/QuoteView";

export const metadata: Metadata = { title: "Quote" };

export default function QuotePage() {
  return (
    <div className="container-store py-6 md:py-8">
      <PageHeader
        eyebrow="Quotes"
        title="Quote"
        actions={
          <Link href="/quotes" className="text-sm font-medium text-brand hover:underline">
            All quotes
          </Link>
        }
      />
      <Suspense fallback={<Skeleton className="h-80" />}>
        <QuoteView />
      </Suspense>
    </div>
  );
}
