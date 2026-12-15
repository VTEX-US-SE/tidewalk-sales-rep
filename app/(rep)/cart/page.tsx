import type { Metadata } from "next";

import { PageHeader } from "@/components/kit/ui";
import { OrderReview } from "@/components/order/OrderReview";

export const metadata: Metadata = { title: "Order review" };

export default function CartPage() {
  return (
    <div className="container-store py-6 md:py-8">
      <PageHeader eyebrow="New order" title="Order review" description="Check the ship-to address, quantities and live VTEX pricing before placing the order." />
      <OrderReview />
    </div>
  );
}
