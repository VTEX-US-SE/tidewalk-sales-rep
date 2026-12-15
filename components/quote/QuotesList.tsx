"use client";

import Link from "next/link";
import { useEffect, useState } from "react";

import { btn, EmptyState, Pill, Skeleton, statusTone } from "@/components/kit/ui";
import { api, formatDate, formatUsd } from "@/components/order/format";
import { Alert } from "@/components/order/parts";
import type { Customer, QuoteSummary } from "@/lib/contract";

type State = { status: "loading" } | { status: "error"; message: string } | { status: "ready"; customer: Customer | null; quotes: QuoteSummary[] };

/** Quotes of the acting customer. */
export function QuotesList() {
  const [state, setState] = useState<State>({ status: "loading" });
  const [attempt, setAttempt] = useState(0);

  useEffect(() => {
    let alive = true;
    (async () => {
      try {
        const { customer } = await api<{ customer: Customer | null }>("/api/acting-as");
        if (!customer) {
          if (alive) setState({ status: "ready", customer: null, quotes: [] });
          return;
        }
        const { quotes } = await api<{ quotes: QuoteSummary[] }>("/api/quotes");
        if (alive) setState({ status: "ready", customer, quotes: quotes ?? [] });
      } catch (e) {
        if (alive) setState({ status: "error", message: e instanceof Error ? e.message : "Could not load quotes." });
      }
    })();
    return () => {
      alive = false;
    };
  }, [attempt]);

  if (state.status === "loading")
    return (
      <div className="space-y-2" aria-busy="true">
        {Array.from({ length: 4 }, (_, i) => (
          <Skeleton key={i} className="h-14" />
        ))}
      </div>
    );

  if (state.status === "error")
    return (
      <Alert
        title="Couldn't load quotes"
        action={
          <button
            className={btn.secondary}
            onClick={() => {
              setState({ status: "loading" });
              setAttempt((n) => n + 1);
            }}
          >
            Try again
          </button>
        }
      >
        {state.message}
      </Alert>
    );

  if (!state.customer)
    return (
      <EmptyState title="No customer selected" action={<Link href="/customers" className={btn.primary}>Choose a customer</Link>}>
        Pick a customer to see their quotes.
      </EmptyState>
    );

  if (!state.quotes.length)
    return (
      <EmptyState title={`No quotes yet for ${state.customer.corporateName}`} action={<Link href="/cart" className={btn.primary}>Build one from the cart</Link>}>
        In the order review, use &ldquo;Save as quote&rdquo; to send the cart to the customer as a quote. New quotes can take a few seconds to show up.
      </EmptyState>
    );

  const quotes = state.quotes;
  return (
    <>
      <p className="mb-3 text-sm text-muted">
        {quotes.length.toLocaleString("en-US")} {quotes.length === 1 ? "quote" : "quotes"} for <span className="font-medium text-ink">{state.customer.corporateName}</span>
      </p>

      <div className="hidden overflow-x-auto rounded-card border border-line bg-white md:block">
        <table className="data">
          <thead>
            <tr>
              <th>Quote</th>
              <th>Created</th>
              <th>Status</th>
              <th className="text-right">Version</th>
              <th className="text-right">Units</th>
              <th className="text-right">Total</th>
            </tr>
          </thead>
          <tbody>
            {quotes.map((q) => (
              <tr key={q.id} className="hover:bg-brand-tint/40">
                <td>
                  <Link href={`/quotes/${q.id}`} className="font-medium text-brand hover:underline">
                    {q.label || `Quote ${q.id.slice(0, 8)}`}
                  </Link>
                  {q.fromSalesApp && <RepTag />}
                </td>
                <td className="tabular-nums">{formatDate(q.createdAt)}</td>
                <td>
                  <Pill tone={statusTone(q.status)}>{q.statusLabel}</Pill>
                </td>
                <td className="text-right tabular-nums">{q.version ? `v${q.version}` : "—"}</td>
                <td className="text-right tabular-nums">{q.units.toLocaleString("en-US")}</td>
                <td className="text-right font-medium tabular-nums">{formatUsd(q.total)}</td>
              </tr>
            ))}
          </tbody>
        </table>
      </div>

      <ul className="space-y-3 md:hidden">
        {quotes.map((q) => (
          <li key={q.id}>
            <Link href={`/quotes/${q.id}`} className="block rounded-card border border-line bg-white p-4 hover:border-brand-muted">
              <div className="flex items-start justify-between gap-3">
                <div className="min-w-0">
                  <p className="truncate font-medium text-brand">{q.label || `Quote ${q.id.slice(0, 8)}`}</p>
                  <p className="mt-0.5 text-xs text-muted tabular-nums">
                    {formatDate(q.createdAt)} · {q.units.toLocaleString("en-US")} units{q.version ? ` · v${q.version}` : ""}
                  </p>
                </div>
                <p className="font-semibold tabular-nums text-ink">{formatUsd(q.total)}</p>
              </div>
              <div className="mt-3 flex flex-wrap items-center gap-2">
                <Pill tone={statusTone(q.status)}>{q.statusLabel}</Pill>
                {q.fromSalesApp && <RepTag />}
              </div>
            </Link>
          </li>
        ))}
      </ul>
    </>
  );
}

function RepTag() {
  return <span className="ml-2 inline-flex items-center rounded-full bg-amber/25 px-2 py-0.5 text-[11px] font-semibold text-brand-deep">By rep</span>;
}
