"use client";

import Link from "next/link";
import { useEffect, useState } from "react";

import { btn, EmptyState, Pill, Skeleton, statusTone } from "@/components/kit/ui";
import type { Customer, OrderSummary } from "@/lib/contract";

import { api, formatDate, formatUsd } from "./format";
import { Alert } from "./parts";

type State = { status: "loading" } | { status: "error"; message: string } | { status: "ready"; customer: Customer | null; orders: OrderSummary[] };

/** Orders of the acting customer. */
export function OrdersList() {
  const [state, setState] = useState<State>({ status: "loading" });
  const [attempt, setAttempt] = useState(0);

  useEffect(() => {
    let alive = true;
    (async () => {
      try {
        const { customer } = await api<{ customer: Customer | null }>("/api/acting-as");
        if (!customer) {
          if (alive) setState({ status: "ready", customer: null, orders: [] });
          return;
        }
        const { orders } = await api<{ orders: OrderSummary[] }>("/api/orders");
        if (alive) setState({ status: "ready", customer, orders: orders ?? [] });
      } catch (e) {
        if (alive) setState({ status: "error", message: e instanceof Error ? e.message : "Could not load orders." });
      }
    })();
    return () => {
      alive = false;
    };
  }, [attempt]);

  if (state.status === "loading")
    return (
      <div className="space-y-2" aria-busy="true">
        {Array.from({ length: 5 }, (_, i) => (
          <Skeleton key={i} className="h-14" />
        ))}
      </div>
    );

  if (state.status === "error")
    return (
      <Alert
        title="Couldn't load orders"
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
        Pick a customer to see their order history.
      </EmptyState>
    );

  if (!state.orders.length)
    return (
      <EmptyState title={`No orders yet for ${state.customer.corporateName}`} action={<Link href="/catalog" className={btn.primary}>Start an order</Link>}>
        Orders you place on this customer&apos;s behalf show up here.
      </EmptyState>
    );

  const orders = [...state.orders].sort((a, b) => b.createdAt.localeCompare(a.createdAt));

  return (
    <>
      <p className="mb-3 text-sm text-muted">
        {orders.length.toLocaleString("en-US")} {orders.length === 1 ? "order" : "orders"} for <span className="font-medium text-ink">{state.customer.corporateName}</span>
      </p>

      {/* Tablet and up: table */}
      <div className="hidden overflow-x-auto rounded-card border border-line bg-white md:block">
        <table className="data">
          <thead>
            <tr>
              <th>Order</th>
              <th>Placed</th>
              <th>Status</th>
              <th className="text-right">Items</th>
              <th className="text-right">Total</th>
            </tr>
          </thead>
          <tbody>
            {orders.map((o) => (
              <tr key={o.orderId} className="hover:bg-brand-tint/40">
                <td>
                  <Link href={`/orders/${encodeURIComponent(o.orderId)}`} className="font-medium text-brand underline-offset-2 hover:underline">
                    {o.orderId}
                  </Link>
                  {o.placedByRep && <RepTag name={o.placedByRep} />}
                </td>
                <td className="tabular-nums">{formatDate(o.createdAt)}</td>
                <td>
                  <Pill tone={statusTone(o.status)}>{o.statusLabel || o.status}</Pill>
                </td>
                <td className="text-right tabular-nums">{o.items.toLocaleString("en-US")}</td>
                <td className="text-right font-medium tabular-nums">{formatUsd(o.total)}</td>
              </tr>
            ))}
          </tbody>
        </table>
      </div>

      {/* Phone: cards */}
      <ul className="space-y-3 md:hidden">
        {orders.map((o) => (
          <li key={o.orderId}>
            <Link href={`/orders/${encodeURIComponent(o.orderId)}`} className="block rounded-card border border-line bg-white p-4 hover:border-brand-muted">
            <div className="flex items-start justify-between gap-3">
              <div className="min-w-0">
                <p className="truncate font-medium text-brand">{o.orderId}</p>
                <p className="mt-0.5 text-xs text-muted tabular-nums">
                  {formatDate(o.createdAt)} · {o.items.toLocaleString("en-US")} {o.items === 1 ? "item" : "items"}
                </p>
              </div>
              <p className="font-semibold tabular-nums text-ink">{formatUsd(o.total)}</p>
            </div>
            <div className="mt-3 flex flex-wrap items-center gap-2">
              <Pill tone={statusTone(o.status)}>{o.statusLabel || o.status}</Pill>
              {o.placedByRep && <RepTag name={o.placedByRep} />}
            </div>
            </Link>
          </li>
        ))}
      </ul>
    </>
  );
}

function RepTag({ name }: { name: string }) {
  return (
    <span title={`Placed by ${name}`} className="ml-2 inline-flex items-center rounded-full bg-amber/25 px-2 py-0.5 text-[11px] font-semibold text-brand-deep md:ml-2">
      Placed by rep
    </span>
  );
}
