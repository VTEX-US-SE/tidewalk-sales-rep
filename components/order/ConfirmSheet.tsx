"use client";

import { useEffect, useRef } from "react";

import { CloseIcon } from "@/components/kit/icons";
import { btn } from "@/components/kit/ui";
import type { Address, Customer, Rep, Simulation } from "@/lib/contract";

import { formatAddress, formatUsd } from "./format";
import { SummaryRow } from "./parts";

/** Step 2 of placing an order: the dry-run result, confirmed before the real call. */
export function ConfirmSheet({
  customer,
  rep,
  address,
  simulation,
  units,
  poNumber,
  note,
  payload,
  placing,
  onCancel,
  onConfirm,
}: {
  customer: Customer;
  rep: Rep | null;
  address?: Address;
  simulation: Simulation | null;
  units: number;
  poNumber?: string;
  note?: string;
  payload: unknown;
  placing: boolean;
  onCancel: () => void;
  onConfirm: () => void;
}) {
  const ref = useRef<HTMLDialogElement>(null);

  useEffect(() => {
    const d = ref.current;
    if (d && !d.open) d.showModal();
  }, []);

  const addr = address ? formatAddress(address) : null;

  return (
    <dialog
      ref={ref}
      aria-labelledby="confirm-title"
      onCancel={(e) => {
        e.preventDefault();
        if (!placing) onCancel();
      }}
      className="m-0 mt-auto max-h-[92vh] w-full max-w-none rounded-t-2xl bg-white p-0 backdrop:bg-black/40 sm:m-auto sm:max-w-lg sm:rounded-card"
    >
      <div className="flex items-center justify-between border-b border-line px-5 py-4">
        <h2 id="confirm-title" className="font-display text-xl text-ink">
          Confirm order
        </h2>
        <button aria-label="Close" onClick={onCancel} disabled={placing} className="text-muted hover:text-ink disabled:opacity-40">
          <CloseIcon size={20} />
        </button>
      </div>

      <div className="space-y-5 px-5 py-4 text-sm">
        <p className="rounded-md bg-brand-tint px-3 py-2 text-brand">
          Placed by <strong>{rep?.name ?? "you"}</strong> on behalf of <strong>{customer.corporateName}</strong>
        </p>

        <dl className="grid gap-4 sm:grid-cols-2">
          <div>
            <dt className="text-xs uppercase tracking-wide text-muted">Customer</dt>
            <dd className="mt-1 text-ink">
              {customer.corporateName}
              {customer.document && <span className="block text-muted">EIN {customer.document}</span>}
            </dd>
          </div>
          <div>
            <dt className="text-xs uppercase tracking-wide text-muted">Ship to</dt>
            <dd className="mt-1 text-ink">
              {addr ? (
                <>
                  {address?.name && <span className="block">{address.name}</span>}
                  <span className="block">{addr.line1}</span>
                  <span className="block text-muted">{addr.line2}</span>
                </>
              ) : (
                "—"
              )}
            </dd>
          </div>
          <div>
            <dt className="text-xs uppercase tracking-wide text-muted">Payment</dt>
            <dd className="mt-1 text-ink">{customer.paymentLabel}</dd>
          </div>
          {poNumber && (
            <div>
              <dt className="text-xs uppercase tracking-wide text-muted">PO number</dt>
              <dd className="mt-1 text-ink">{poNumber}</dd>
            </div>
          )}
          {note && (
            <div className="sm:col-span-2">
              <dt className="text-xs uppercase tracking-wide text-muted">Note</dt>
              <dd className="mt-1 whitespace-pre-line text-ink">{note}</dd>
            </div>
          )}
        </dl>

        {simulation && (
          <dl className="space-y-2 rounded-md bg-panel p-3">
            <SummaryRow label={`Subtotal (${units.toLocaleString("en-US")} units)`} value={formatUsd(simulation.subtotal)} />
            <SummaryRow label="Shipping" value={simulation.shipping ? formatUsd(simulation.shipping) : "Free"} />
            <SummaryRow strong label="Total" value={formatUsd(simulation.total)} />
          </dl>
        )}

        <details className="rounded-md border border-line">
          <summary className="cursor-pointer px-3 py-2 text-xs font-medium text-muted">VTEX order payload</summary>
          <pre className="max-h-64 overflow-auto border-t border-line bg-panel p-3 text-[11px] leading-relaxed text-body">{JSON.stringify(payload, null, 2)}</pre>
        </details>
      </div>

      <div className="flex flex-col-reverse gap-2 border-t border-line px-5 py-4 sm:flex-row sm:justify-end">
        <button onClick={onCancel} disabled={placing} className={btn.secondary}>
          Back to order
        </button>
        <button onClick={onConfirm} disabled={placing} className={btn.primary}>
          {placing ? "Placing order…" : "Place order"}
        </button>
      </div>
    </dialog>
  );
}
