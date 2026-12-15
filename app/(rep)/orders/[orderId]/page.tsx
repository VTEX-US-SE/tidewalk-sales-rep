import type { Metadata } from "next";
import { Suspense } from "react";

import { Skeleton } from "@/components/kit/ui";
import { OrderDetailView } from "@/components/order/OrderDetailView";

export const metadata: Metadata = { title: "Order" };

export default function OrderPage() {
  return (
    <Suspense
      fallback={
        <div className="container-store py-8">
          <Skeleton className="h-64 w-full" />
        </div>
      }
    >
      <OrderDetailView />
    </Suspense>
  );
}
