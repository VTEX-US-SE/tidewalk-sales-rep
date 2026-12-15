import type { Metadata } from "next";
import { Suspense } from "react";

import { Logo } from "@/components/kit/Logo";
import { Skeleton } from "@/components/kit/ui";
import { LoginForm } from "@/components/shell/LoginForm";

export const metadata: Metadata = { title: "Sign in" };

export default function LoginPage() {
  return (
    <main className="flex flex-1 items-center justify-center bg-page px-4 py-10">
      <div className="w-full max-w-[420px]">
        <div className="rounded-card border border-line bg-white p-6 shadow-sm sm:p-8">
          <div className="mb-6 flex flex-col items-center gap-3 text-center">
            <Logo />
            <p className="eyebrow text-brand-hover sm:hidden">Sales Rep</p>
            <h1 className="font-display text-2xl font-medium text-ink">Sign in to order for your customers</h1>
          </div>
          <Suspense
            fallback={
              <div className="flex flex-col gap-4" aria-busy="true">
                <Skeleton className="h-[72px]" />
                <Skeleton className="h-[72px]" />
                <Skeleton className="mt-2 h-11" />
              </div>
            }
          >
            <LoginForm />
          </Suspense>
        </div>
        <p className="mt-4 text-center text-xs text-muted">Use your Tidewalk sales rep account.</p>
      </div>
    </main>
  );
}
