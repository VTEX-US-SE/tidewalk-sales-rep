import { Suspense, type ReactNode } from "react";

import { RepShell, ShellSkeleton } from "@/components/shell/RepShell";

export default function RepLayout({ children }: { children: ReactNode }) {
  return (
    <Suspense fallback={<ShellSkeleton />}>
      <RepShell>{children}</RepShell>
    </Suspense>
  );
}
