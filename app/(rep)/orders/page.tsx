import type { Metadata } from "next";

import { PageHeader } from "@/components/kit/ui";
import { OrdersList } from "@/components/order/OrdersList";

export const metadata: Metadata = { title: "Orders" };

export default function OrdersPage() {
  return (
    <div className="container-store py-6 md:py-8">
      <PageHeader title="Orders" description="Orders for the customer you are acting for, including the ones you placed." />
      <OrdersList />
    </div>
  );
}
