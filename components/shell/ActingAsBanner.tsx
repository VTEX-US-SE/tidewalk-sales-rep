"use client";

import Link from "next/link";
import { usePathname } from "next/navigation";
import { useEffect, useState } from "react";

import type { Customer } from "@/lib/contract";

import { ACTING_AS_EVENT, apiFetch } from "./client-api";

/**
 * Persistent "Ordering for <Customer>" banner. Starts from the server value, then follows
 * client-side changes: the ACTING_AS_EVENT and a refetch on every navigation (layouts don't re-render).
 */
export function ActingAsBanner({ initial }: { initial: Customer | null }) {
  const pathname = usePathname();
  const [customer, setCustomer] = useState<Customer | null>(initial);

  useEffect(() => {
    let alive = true;
    apiFetch<{ customer: Customer | null }>("/api/acting-as").then((r) => {
      if (alive && r.ok) setCustomer(r.data.customer);
    });
    return () => {
      alive = false;
    };
  }, [pathname]);

  useEffect(() => {
    const onChange = (e: Event) => setCustomer((e as CustomEvent<Customer | null>).detail ?? null);
    window.addEventListener(ACTING_AS_EVENT, onChange);
    return () => window.removeEventListener(ACTING_AS_EVENT, onChange);
  }, []);

  if (!customer) return null;
  const place = [customer.city, customer.state].filter(Boolean).join(", ");

  return (
    <div role="status" aria-live="polite" className="border-b border-amber-dark bg-amber text-brand-deep">
      <div className="container-store flex min-h-11 flex-wrap items-center gap-x-2 gap-y-1 py-1.5 text-sm">
        <span className="eyebrow text-[11px]">Ordering for</span>
        <strong className="min-w-0 truncate font-semibold">{customer.corporateName}</strong>
        {place && <span className="hidden text-brand-deep/80 sm:inline">· {place}</span>}
        <span aria-hidden className="hidden sm:inline">
          ·
        </span>
        <Link
          href="/customers"
          className="ml-auto inline-flex min-h-11 items-center rounded-md px-2 font-semibold underline underline-offset-2 hover:bg-amber-dark sm:ml-0"
        >
          Switch customer
        </Link>
      </div>
    </div>
  );
}
