"use client";

import Link from "next/link";
import { useParams, useRouter } from "next/navigation";
import { useEffect, useState } from "react";

import { btn, Card, EmptyState, Pill, Skeleton, statusTone } from "@/components/kit/ui";
import { api, formatDate, formatUsd, RequestError } from "@/components/order/format";
import { Alert, SummaryRow } from "@/components/order/parts";
import type { Customer, QuoteDetail, QuoteLine } from "@/lib/contract";
import { useCart } from "@/lib/cart/store";

import { DryRunSheet } from "./DryRunSheet";

type Load = { status: "loading" } | { status: "error"; message: string; notFound: boolean } | { status: "ready"; customer: Customer; quote: QuoteDetail };

const WARNINGS: Record<string, string> = {
  items_unavailable: "Some items are unavailable for this customer.",
  shipping_unavailable: "The negotiated shipping is not available.",
  payment_unavailable: "The negotiated payment method is not available.",
  address_unavailable: "The quote's address is not available for this customer.",
  payment_account_unavailable: "A stored payment account is not available.",
};

/** One quote of the acting customer: lines, comments, versions and the actions its status allows. */
export function QuoteView() {
  const { id } = useParams<{ id: string }>();
  const [state, setState] = useState<Load>({ status: "loading" });
  const [attempt, setAttempt] = useState(0);

  useEffect(() => {
    let alive = true;
    (async () => {
      try {
        const { customer } = await api<{ customer: Customer | null }>("/api/acting-as");
        if (!customer) throw new RequestError("Pick the customer this quote belongs to first.", 409);
        const { quote } = await api<{ quote: QuoteDetail }>(`/api/quotes/${encodeURIComponent(id)}`);
        if (alive) setState({ status: "ready", customer, quote });
      } catch (e) {
        if (alive) setState({ status: "error", message: e instanceof Error ? e.message : "Could not load the quote.", notFound: e instanceof RequestError && e.status === 404 });
      }
    })();
    return () => {
      alive = false;
    };
  }, [id, attempt]);

  if (state.status === "loading")
    return (
      <div className="grid gap-6 lg:grid-cols-[1fr_360px]" aria-busy="true">
        <Skeleton className="h-80" />
        <Skeleton className="h-64" />
      </div>
    );
  if (state.status === "error")
    return state.notFound ? (
      <EmptyState title="Quote not found" action={<Link href="/quotes" className={btn.primary}>Back to quotes</Link>}>
        It doesn&apos;t exist or belongs to another customer. Switch to that customer to open it.
      </EmptyState>
    ) : (
      <Alert
        title="Couldn't load the quote"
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

  return <QuoteBody key={state.quote.id} customer={state.customer} initial={state.quote} />;
}

type Busy = null | "submit" | "comment";

function QuoteBody({ customer, initial }: { customer: Customer; initial: QuoteDetail }) {
  const router = useRouter();
  const cart = useCart(customer.contractId);
  const [quote, setQuote] = useState(initial);
  const [comment, setComment] = useState("");
  const [busy, setBusy] = useState<Busy>(null);
  const [error, setError] = useState<string | null>(null);
  const [dryRun, setDryRun] = useState<{ action: "submit" | "comment"; payload: unknown } | null>(null);

  // Submit shows the exact call first and runs only on confirm; a comment is sent in one click.
  async function act(action: "submit" | "comment", opts: { dryRun?: boolean } = {}) {
    setBusy(action);
    setError(null);
    try {
      const r = await api<{ quote?: QuoteDetail; payload?: unknown }>(`/api/quotes/${quote.id}`, {
        method: "POST",
        body: { action, ...(action === "comment" ? { content: comment } : {}), ...(opts.dryRun ? { dryRun: true } : {}) },
      });
      if (r.quote) {
        setQuote(r.quote);
        setDryRun(null);
        if (action === "comment") setComment("");
      } else setDryRun({ action, payload: r.payload });
    } catch (e) {
      setDryRun(null);
      setError(e instanceof Error ? e.message : "Something went wrong.");
    } finally {
      setBusy(null);
    }
  }

  function toCart() {
    const lines = quote.lines.filter((l) => l.productId);
    if (cart.lines.length && !window.confirm(`Replace the ${cart.count.toLocaleString("en-US")} units in ${customer.corporateName}'s cart with this quote?`)) return;
    cart.clear();
    for (const l of lines) {
      cart.add({ skuId: l.skuId, productId: l.productId!, name: l.name, color: l.color ?? "—", size: l.size ?? "—", image: l.image, quantity: l.quantity });
    }
    router.push("/cart");
  }

  const subtotal = quote.lines.reduce((n, l) => n + l.total, 0);

  return (
    <div className="grid gap-6 lg:grid-cols-[1fr_360px]">
      <div className="min-w-0 space-y-6">
        <Card className="flex flex-wrap items-center gap-x-6 gap-y-3 p-4">
          <div className="min-w-0 flex-1">
            <p className="text-xs uppercase tracking-wide text-muted">Quote for {customer.corporateName}</p>
            <p className="truncate font-display text-lg text-ink">{quote.label || `Quote ${quote.id.slice(0, 8)}`}</p>
            {quote.createdByRep && <p className="mt-0.5 text-xs text-muted">Prepared by {quote.createdByRep}</p>}
          </div>
          <Pill tone={statusTone(quote.status)}>{quote.statusLabel}</Pill>
        </Card>

        {quote.warnings.length > 0 && (
          <Alert tone="warning" title="VTEX flagged this quote">
            {quote.warnings.map((w) => WARNINGS[w] ?? w).join(" ")}
          </Alert>
        )}
        {quote.declineReason && <Alert title="Declined">{quote.declineReason}</Alert>}

        <section aria-labelledby="quote-lines">
          <h2 id="quote-lines" className="mb-3 font-display text-lg text-ink">
            Items <span className="text-sm text-muted">({quote.units.toLocaleString("en-US")} units)</span>
          </h2>
          {quote.lines.length ? (
            <Card>
              <ul>
                {quote.lines.map((l) => (
                  <LineRow key={l.skuId} line={l} />
                ))}
              </ul>
            </Card>
          ) : (
            <EmptyState title="No items on this quote" />
          )}
        </section>

        <section aria-labelledby="quote-comments">
          <h2 id="quote-comments" className="mb-3 font-display text-lg text-ink">
            Comments
          </h2>
          <Card className="p-4">
            {quote.comments.length ? (
              <ol className="space-y-4">
                {quote.comments.map((c) => (
                  <li key={c.id} className="text-sm">
                    <p className="text-xs text-muted">
                      <span className="font-semibold text-ink">{c.author === "Customer" ? customer.corporateName : "Sales"}</span> · {formatDate(c.createdAt)}
                    </p>
                    <p className="mt-1 whitespace-pre-line text-body">{c.content}</p>
                  </li>
                ))}
              </ol>
            ) : (
              <p className="text-sm text-muted">No comments yet.</p>
            )}
            {quote.actions.comment && (
              <form
                className="mt-4 border-t border-line pt-4"
                onSubmit={(e) => {
                  e.preventDefault();
                  if (comment.trim()) act("comment");
                }}
              >
                <label className="block text-sm">
                  <span className="mb-1 block font-medium text-ink">Add a comment</span>
                  <textarea
                    value={comment}
                    onChange={(e) => setComment(e.target.value)}
                    rows={3}
                    maxLength={3000}
                    placeholder="Pricing context, delivery window, follow-ups…"
                    className="w-full rounded-md border border-[#ccc] bg-white p-3 text-sm focus:border-brand focus:outline-none"
                  />
                </label>
                <div className="mt-2 flex justify-end">
                  <button type="submit" className={btn.secondary} disabled={!comment.trim() || busy !== null}>
                    {busy === "comment" ? "Sending…" : "Add comment"}
                  </button>
                </div>
              </form>
            )}
          </Card>
        </section>

        <section aria-labelledby="quote-versions">
          <h2 id="quote-versions" className="mb-3 font-display text-lg text-ink">
            Versions
          </h2>
          <Card className="p-4">
            {quote.versions.length ? (
              <ul className="divide-y divide-line text-sm">
                {quote.versions.map((v) => (
                  <li key={v.id} className="flex justify-between py-2 first:pt-0 last:pb-0">
                    <span className="font-medium text-ink">Version {v.number}</span>
                    <span className="tabular-nums text-muted">{formatDate(v.sealedAt)}</span>
                  </li>
                ))}
              </ul>
            ) : (
              <p className="text-sm text-muted">No versions yet. VTEX seals a version each time the quote is submitted or reviewed.</p>
            )}
          </Card>
        </section>
      </div>

      <aside className="space-y-4 lg:sticky lg:top-6 lg:self-start">
        <Card className="p-5">
          <h2 className="font-display text-lg text-ink">Quote summary</h2>
          <dl className="mt-4 space-y-2 text-sm">
            <SummaryRow label={`Items (${quote.units.toLocaleString("en-US")} units)`} value={formatUsd(subtotal)} />
            <SummaryRow strong label="Total" value={formatUsd(quote.total)} />
            <SummaryRow label="Created" value={formatDate(quote.createdAt)} />
            {quote.expiresAt && <SummaryRow label="Expires" value={formatDate(quote.expiresAt)} />}
            <SummaryRow label="Version" value={quote.version ? `v${quote.version}` : "—"} />
          </dl>

          <div className="mt-5 space-y-2">
            {quote.actions.submit && (
              <button className={`${btn.primary} h-12 w-full`} disabled={busy !== null} onClick={() => act("submit", { dryRun: true })}>
                {busy === "submit" ? "Submitting…" : "Submit for review"}
              </button>
            )}
            {quote.actions.toCart && (
              <button className={`${btn.secondary} h-12 w-full`} disabled={busy !== null} onClick={toCart}>
                Convert to cart
              </button>
            )}
            {!quote.actions.submit && !quote.actions.toCart && <p className="text-center text-xs text-muted">No actions for a quote in this status.</p>}
          </div>
          {quote.actions.toCart && <p className="mt-2 text-center text-xs text-muted">Loads the quote&apos;s items into this customer&apos;s cart. Prices are re-checked in the order review.</p>}
        </Card>
        {error && (
          <Alert
            title="VTEX rejected the action"
            action={
              <button className={btn.secondary} onClick={() => setError(null)}>
                Dismiss
              </button>
            }
          >
            {error}
          </Alert>
        )}
      </aside>

      {dryRun && (
        <DryRunSheet
          title={dryRun.action === "submit" ? "Submit quote" : "Add comment"}
          payload={dryRun.payload}
          busy={busy !== null}
          confirmLabel="Submit for review"
          onConfirm={dryRun.action === "submit" ? () => act("submit") : undefined}
          onClose={() => setDryRun(null)}
        />
      )}
    </div>
  );
}

function LineRow({ line }: { line: QuoteLine }) {
  return (
    <li className="flex gap-4 border-b border-line p-4 last:border-0">
      <div className="h-16 w-16 shrink-0 overflow-hidden rounded-md bg-[#f4f1ea]">
        {line.image && (
          // eslint-disable-next-line @next/next/no-img-element
          <img src={line.image.replace(/^http:/, "https:")} alt="" className="h-full w-full object-contain p-1" />
        )}
      </div>
      <div className="min-w-0 flex-1">
        <p className="font-medium text-ink">{line.name}</p>
        <p className="mt-0.5 text-xs text-muted">
          {line.color && line.size ? `${line.color} · Size ${line.size} · ` : ""}SKU {line.skuId}
        </p>
        <p className="mt-1 text-xs text-muted tabular-nums">
          {line.quantity.toLocaleString("en-US")} × {formatUsd(line.unitPrice)}
          {line.listPrice !== undefined && <span className="ml-2 text-subtle line-through">{formatUsd(line.listPrice)}</span>}
        </p>
      </div>
      <p className="w-24 text-right text-sm font-semibold tabular-nums text-ink">{formatUsd(line.total)}</p>
    </li>
  );
}
