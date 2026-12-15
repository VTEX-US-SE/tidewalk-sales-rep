import { Suspense } from "react";

import { Skeleton } from "@/components/kit/ui";
import { ProductView } from "@/components/catalog/ProductView";

export default function ProductPage() {
  return (
    <Suspense
      fallback={
        <div className="container-store py-8">
          <Skeleton className="aspect-square w-full max-w-xl" />
        </div>
      }
    >
      <ProductView />
    </Suspense>
  );
}
