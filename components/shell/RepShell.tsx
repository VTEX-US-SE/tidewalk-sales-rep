import { redirect } from "next/navigation";
import type { ReactNode } from "react";

import { Logo } from "@/components/kit/Logo";
import { Skeleton } from "@/components/kit/ui";

import { ActingAsBanner } from "./ActingAsBanner";
import { BottomTabsView, TopNavView } from "./nav-views";
import { BottomTabs, TopNav } from "./RepNav";
import { SignOutButton } from "./SignOutButton";
import { getActingAs, getMe } from "./server";

function Frame({ header, banner, children, loading = false }: { header: ReactNode; banner?: ReactNode; children: ReactNode; loading?: boolean }) {
  return (
    <div className="flex min-h-full flex-1 flex-col">
      <a
        href="#main"
        className="sr-only focus:not-sr-only focus:absolute focus:left-2 focus:top-2 focus:z-50 focus:rounded focus:bg-white focus:px-3 focus:py-1"
      >
        Skip to content
      </a>
      <header className="sticky top-0 z-40 bg-white shadow-[0_1px_0_var(--color-line)]">
        <div className="container-store flex h-16 items-center gap-3">
          <Logo />
          <div className="ml-auto flex min-w-0 items-center gap-3">{header}</div>
        </div>
        {loading ? <TopNavView pathname={null} /> : <TopNav />}
        {banner}
      </header>
      <main id="main" className="flex-1 pb-[calc(4rem+env(safe-area-inset-bottom))] lg:pb-0">
        {children}
      </main>
      {loading ? <BottomTabsView pathname={null} /> : <BottomTabs />}
    </div>
  );
}

/** Shown while the session loads (Suspense fallback of the rep layout). */
export function ShellSkeleton() {
  return (
    <Frame
      loading
      header={
        <>
          <Skeleton className="hidden h-8 w-40 sm:block" />
          <Skeleton className="h-11 w-24" />
        </>
      }
    >
      <div className="container-store py-8" aria-busy="true" aria-label="Loading">
        <Skeleton className="mb-3 h-4 w-32" />
        <Skeleton className="mb-8 h-9 w-64" />
        <div className="grid gap-4 md:grid-cols-2 xl:grid-cols-3">
          {Array.from({ length: 6 }, (_, i) => (
            <Skeleton key={i} className="h-36" />
          ))}
        </div>
      </div>
    </Frame>
  );
}

/** Rep shell: session gate, header with the rep, acting-as banner and nav. */
export async function RepShell({ children }: { children: ReactNode }) {
  const me = await getMe();
  if (me.status === "unauthenticated") redirect("/login");

  if (me.status === "unavailable") {
    return (
      <Frame header={<SignOutButton />}>
        <div role="alert" className="border-b border-warning/30 bg-warning-bg">
          <p className="container-store py-3 text-sm text-warning">
            We couldn&apos;t load your sales rep session ({me.message}). Some pages may not work until the server is reachable.
          </p>
        </div>
        {children}
      </Frame>
    );
  }

  const rep = me.data;
  const acting = await getActingAs();
  return (
    <Frame
      banner={<ActingAsBanner initial={acting} />}
      header={
        <>
          <div className="min-w-0 text-right leading-tight">
            <p className="truncate text-sm font-semibold text-ink">{rep.name}</p>
            <p className="hidden truncate text-xs text-muted sm:block">{rep.teamName}</p>
          </div>
          <SignOutButton />
        </>
      }
    >
      {children}
    </Frame>
  );
}
