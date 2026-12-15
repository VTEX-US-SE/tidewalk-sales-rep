"use client";

import Link from "next/link";
import { useRouter } from "next/navigation";
import { useEffect, useMemo, useState } from "react";

import { BuildingIcon, CheckCircleIcon, TruckIcon, WalletIcon } from "@/components/kit/icons";
import { btn, Card, EmptyState, Skeleton } from "@/components/kit/ui";
import type { Address, CartLine, Customer, PlacedOrder, Rep, Simulation, SimulatedLine } from "@/lib/contract";
import { useCart } from "@/lib/cart/store";
import { DryRunSheet } from "@/components/quote/DryRunSheet";

import { ConfirmSheet } from "./ConfirmSheet";
import { api, formatAddress, formatUsd, RequestError } from "./format";
import { Alert, DcBadge, QuantityStepper, SummaryRow } from "./parts";

type Load<T> = { status: "loading" } | { status: "error"; message: string } | { status: "ready"; data: T };

/** Loads the acting customer (and the rep, for the "placed by" line), then renders the cart review. */
export function OrderReview() {
  const [customer, setCustomer] = useState<Load<Customer | null>>({ status: "loading" });
  const [rep, setRep] = useState<Rep | null>(null);
  const [attempt, setAttempt] = useState(0);

  useEffect(() => {
    let alive = true;
    api<{ customer: Customer | null }>("/api/acting-as")
      .then((r) => alive && setCustomer({ status: "ready", data: r.customer }))
      .catch((e: unknown) => alive && setCustomer({ status: "error", message: e instanceof Error ? e.message : "Could not load the customer." }));
    api<{ rep: Rep }>("/api/me")
      .then((r) => alive && setRep(r.rep))
      .catch(() => undefined);
    return () => {
      alive = false;
    };
  }, [attempt]);

  if (customer.status === "loading") return <ReviewSkeleton />;
  if (customer.status === "error")
    return (
      <Alert
        title="Couldn't load the acting customer"
        action={
          <button
            className={btn.secondary}
            onClick={() => {
              setCustomer({ status: "loading" });
              setAttempt((n) => n + 1);
            }}
          >
            Try again
          </button>
        }
      >
        {customer.message}
      </Alert>
    );
  if (!customer.data)
    return (
      <EmptyState title="No customer selected" action={<Link href="/customers" className={btn.primary}>Choose a customer</Link>}>
        Pick the customer you are ordering for. Each customer has its own cart.
      </EmptyState>
    );
  return <CartReview key={customer.data.contractId} customer={customer.data} rep={rep} />;
}

type SimState = { key: string; status: "loading" } | { key: string; status: "error"; message: string } | { key: string; status: "ready"; data: Simulation };
type PlaceState =
  | { step: "idle" }
  | { step: "reviewing" }
  | { step: "sheet"; payload: unknown }
  | { step: "placing"; payload: unknown }
  | { step: "placed"; order: PlacedOrder }
  | { step: "error"; message: string; payload?: unknown };

type QuoteState =
  | { step: "idle" }
  | { step: "saving" }
  | { step: "dryRun"; payload: unknown }
  | { step: "creating"; payload: unknown }
  | { step: "error"; message: string };

function CartReview({ customer, rep }: { customer: Customer; rep: Rep | null }) {
  const cart = useCart(customer.contractId);
  const lines = cart.lines;
  const [addressId, setAddressId] = useState(customer.addresses[0]?.id ?? "");
  const [poNumber, setPoNumber] = useState("");
  const [note, setNote] = useState("");
  const [sim, setSim] = useState<SimState | null>(null);
  const [place, setPlace] = useState<PlaceState>({ step: "idle" });
  const [quote, setQuote] = useState<QuoteState>({ step: "idle" });
  const router = useRouter();

  const draftLines = useMemo(() => lines.map((l) => ({ skuId: l.skuId, quantity: l.quantity })), [lines]);
  const simKey = JSON.stringify([draftLines, addressId]);

  // Live simulation, debounced; the latest key wins.
  useEffect(() => {
    if (!draftLines.length) return;
    const ctrl = new AbortController();
    const t = setTimeout(() => {
      setSim({ key: simKey, status: "loading" });
      api<{ simulation: Simulation }>("/api/simulate", { method: "POST", body: { lines: draftLines, addressId: addressId || undefined }, signal: ctrl.signal })
        .then((r) => setSim({ key: simKey, status: "ready", data: r.simulation }))
        .catch((e: unknown) => {
          if (e instanceof DOMException && e.name === "AbortError") return;
          setSim({ key: simKey, status: "error", message: e instanceof Error ? e.message : "Simulation failed." });
        });
    }, 350);
    return () => {
      clearTimeout(t);
      ctrl.abort();
    };
  }, [simKey, draftLines, addressId]);

  const current = sim && sim.key === simKey ? sim : null;
  const simulation = current?.status === "ready" ? current.data : null;
  const simLoading = !current || current.status === "loading";
  const byS = useMemo(() => new Map<string, SimulatedLine>((simulation?.lines ?? []).map((l) => [l.skuId, l])), [simulation]);
  const unavailable = simulation ? lines.filter((l) => byS.get(l.skuId)?.available === false) : [];

  const groups = useMemo(() => {
    const map = new Map<string, CartLine[]>();
    for (const l of lines) map.set(l.productId, [...(map.get(l.productId) ?? []), l]);
    return [...map.values()];
  }, [lines]);

  const units = lines.reduce((n, l) => n + l.quantity, 0);
  const address = customer.addresses.find((a) => a.id === addressId);
  const draft = { contractId: customer.contractId, addressId, lines: draftLines, poNumber: poNumber.trim() || undefined, note: note.trim() || undefined };
  const canSubmit = !!lines.length && !!addressId && !!simulation && !unavailable.length && place.step !== "reviewing" && place.step !== "placing";

  async function reviewPayload() {
    setPlace({ step: "reviewing" });
    try {
      const r = await api<{ payload?: unknown }>("/api/orders", { method: "POST", body: { ...draft, dryRun: true } });
      setPlace({ step: "sheet", payload: r.payload ?? r });
    } catch (e) {
      setPlace({ step: "error", message: errorText(e) });
    }
  }

  async function placeOrder(payload: unknown) {
    setPlace({ step: "placing", payload });
    try {
      const r = await api<{ order: PlacedOrder }>("/api/orders", { method: "POST", body: draft });
      cart.clear();
      setPlace({ step: "placed", order: r.order });
    } catch (e) {
      setPlace({ step: "error", message: errorText(e), payload });
    }
  }

  const quoteDraft = { contractId: customer.contractId, addressId: addressId || undefined, lines: draftLines, note: draft.note };

  // Step 1: dry run (the exact calls). Step 2, only when the rep confirms: the real call.
  async function previewQuote() {
    setQuote({ step: "saving" });
    try {
      const r = await api<{ payload?: unknown }>("/api/quotes", { method: "POST", body: { ...quoteDraft, dryRun: true } });
      setQuote({ step: "dryRun", payload: r.payload });
    } catch (e) {
      setQuote({ step: "error", message: errorText(e) });
    }
  }

  async function createQuote(payload: unknown) {
    setQuote({ step: "creating", payload });
    try {
      const r = await api<{ quote?: { id: string }; payload?: unknown }>("/api/quotes", { method: "POST", body: quoteDraft });
      if (r.quote) router.push(`/quotes/${r.quote.id}`);
      else setQuote({ step: "dryRun", payload: r.payload });
    } catch (e) {
      setQuote({ step: "error", message: errorText(e) });
    }
  }

  if (place.step === "placed") return <Placed order={place.order} customer={customer} />;

  if (!lines.length)
    return (
      <>
        <CustomerCard customer={customer} />
        <div className="mt-6">
          <EmptyState title={`No items in ${customer.corporateName}'s order`} action={<Link href="/catalog" className={btn.primary}>Browse catalog</Link>}>
            Add products from the catalog to start an order on this customer&apos;s behalf.
          </EmptyState>
        </div>
      </>
    );

  return (
    <div className="grid gap-6 lg:grid-cols-[1fr_360px]">
      <div className="min-w-0 space-y-6">
        <CustomerCard customer={customer} />

        <section aria-labelledby="ship-to">
          <h2 id="ship-to" className="mb-3 flex items-center gap-2 font-display text-lg text-ink">
            <TruckIcon size={18} className="text-brand" /> Ship to
          </h2>
          {customer.addresses.length ? (
            <div className="grid gap-3 sm:grid-cols-2" role="radiogroup" aria-label="Ship-to address">
              {customer.addresses.map((a) => (
                <AddressCard key={a.id} address={a} checked={a.id === addressId} onSelect={() => setAddressId(a.id)} />
              ))}
            </div>
          ) : (
            <Alert tone="warning">This customer has no ship-to address on file. Add one in VTEX before placing the order.</Alert>
          )}
        </section>

        <section aria-labelledby="lines">
          <div className="mb-3 flex items-baseline justify-between gap-2">
            <h2 id="lines" className="font-display text-lg text-ink">
              Items <span className="text-sm text-muted">({units.toLocaleString("en-US")} units)</span>
            </h2>
            <button
              className="text-xs text-danger hover:underline"
              onClick={() => {
                if (window.confirm("Remove all items from this order?")) cart.clear();
              }}
            >
              Clear all
            </button>
          </div>
          <Card>
            <ul>
              {groups.map((g) => (
                <li key={g[0].productId} className="border-b border-line p-4 last:border-0">
                  <div className="flex gap-4">
                    <div className="h-16 w-16 shrink-0 overflow-hidden rounded-md bg-[#f4f1ea] sm:h-20 sm:w-20">
                      {g[0].image && (
                        // eslint-disable-next-line @next/next/no-img-element
                        <img src={g[0].image.replace(/^http:/, "https:")} alt="" className="h-full w-full object-contain p-1" />
                      )}
                    </div>
                    <div className="min-w-0 flex-1">
                      <p className="font-medium text-ink">{g[0].name}</p>
                      <ul className="mt-2 divide-y divide-line">
                        {g.map((l) => (
                          <LineRow key={l.skuId} line={l} sim={byS.get(l.skuId)} loading={simLoading} onQty={(n) => cart.setQuantity(l.skuId, n)} onRemove={() => cart.remove(l.skuId)} />
                        ))}
                      </ul>
                    </div>
                  </div>
                </li>
              ))}
            </ul>
          </Card>
        </section>

        <section aria-labelledby="details" className="grid gap-4 sm:grid-cols-2">
          <h2 id="details" className="sr-only">
            Order details
          </h2>
          <label className="block text-sm">
            <span className="mb-1 block font-medium text-ink">PO number</span>
            <input
              value={poNumber}
              onChange={(e) => setPoNumber(e.target.value)}
              maxLength={40}
              placeholder="e.g. PO-104233"
              className="h-10 w-full rounded-md border border-[#ccc] bg-white px-3 text-sm focus:border-brand focus:outline-none"
            />
          </label>
          <label className="block text-sm sm:row-span-2">
            <span className="mb-1 block font-medium text-ink">Note to the customer</span>
            <textarea
              value={note}
              onChange={(e) => setNote(e.target.value)}
              rows={3}
              maxLength={500}
              placeholder="Delivery window, case-pack substitutions, follow-ups…"
              className="w-full rounded-md border border-[#ccc] bg-white p-3 text-sm focus:border-brand focus:outline-none"
            />
          </label>
        </section>
      </div>

      <aside className="space-y-4 lg:sticky lg:top-6 lg:self-start">
        <Card className="p-5">
          <h2 className="font-display text-lg text-ink">Order summary</h2>
          {current?.status === "error" ? (
            <div className="mt-4">
              <Alert title="Pricing unavailable">{current.message}</Alert>
            </div>
          ) : (
            <dl className="mt-4 space-y-2 text-sm">
              <SummaryRow label={`Subtotal (${units.toLocaleString("en-US")} units)`} value={simulation ? formatUsd(simulation.subtotal) : <Skeleton className="h-4 w-16" />} />
              <SummaryRow label="Shipping" value={simulation ? (simulation.shipping ? formatUsd(simulation.shipping) : "Free") : <Skeleton className="h-4 w-12" />} />
              <SummaryRow strong label="Total" value={simulation ? formatUsd(simulation.total) : <Skeleton className="h-5 w-20" />} />
            </dl>
          )}
          {simulation && simLoading && <p className="mt-2 text-xs text-muted">Updating prices…</p>}

          <div className="mt-5 flex items-start gap-3 rounded-md bg-panel p-3 text-sm">
            <WalletIcon size={18} className="mt-0.5 shrink-0 text-brand" />
            <div>
              <p className="text-xs uppercase tracking-wide text-muted">Payment</p>
              <p className="font-medium text-ink">{customer.paymentLabel}</p>
            </div>
          </div>

          {unavailable.length > 0 && (
            <div className="mt-4">
              <Alert tone="warning">
                {unavailable.length === 1 ? "1 item is" : `${unavailable.length} items are`} unavailable for this address. Remove {unavailable.length === 1 ? "it" : "them"} to continue.
              </Alert>
            </div>
          )}

          <button onClick={reviewPayload} disabled={!canSubmit} className={`${btn.primary} mt-5 h-12 w-full`}>
            {place.step === "reviewing" ? "Preparing…" : "Review payload"}
          </button>
          <button onClick={previewQuote} disabled={!lines.length || quote.step === "saving" || quote.step === "creating" || place.step === "placing"} className={`${btn.secondary} mt-2 h-11 w-full`}>
            {quote.step === "saving" ? "Saving quote…" : "Save as quote"}
          </button>
          <p className="mt-2 text-center text-xs text-muted">Nothing is sent to VTEX until you confirm. A quote is saved for the customer as a Draft, with your note.</p>
        </Card>

        {quote.step === "error" && (
          <Alert
            title="Couldn't save the quote"
            action={
              <button className={btn.secondary} onClick={() => setQuote({ step: "idle" })}>
                Dismiss
              </button>
            }
          >
            {quote.message}
          </Alert>
        )}

        {place.step === "error" && (
          <Alert
            title="VTEX rejected the order"
            action={
              <button className={btn.secondary} onClick={() => setPlace({ step: "idle" })}>
                Dismiss
              </button>
            }
          >
            {place.message}
          </Alert>
        )}
      </aside>

      {(quote.step === "dryRun" || quote.step === "creating") && (
        <DryRunSheet
          title="Save as quote"
          payload={quote.payload}
          busy={quote.step === "creating"}
          confirmLabel="Create quote"
          onConfirm={() => createQuote(quote.payload)}
          onClose={() => setQuote({ step: "idle" })}
        />
      )}

      {(place.step === "sheet" || place.step === "placing") && (
        <ConfirmSheet
          customer={customer}
          rep={rep}
          address={address}
          simulation={simulation}
          units={units}
          poNumber={draft.poNumber}
          note={draft.note}
          payload={place.payload}
          placing={place.step === "placing"}
          onCancel={() => setPlace({ step: "idle" })}
          onConfirm={() => placeOrder(place.payload)}
        />
      )}
    </div>
  );
}

function errorText(e: unknown): string {
  if (e instanceof RequestError) return e.message;
  return e instanceof Error ? e.message : "Something went wrong.";
}

function CustomerCard({ customer }: { customer: Customer }) {
  return (
    <Card className="flex flex-wrap items-center gap-x-6 gap-y-3 p-4">
      <div className="grid h-11 w-11 shrink-0 place-items-center rounded-full bg-brand-tint text-brand">
        <BuildingIcon size={20} />
      </div>
      <div className="min-w-0 flex-1">
        <p className="text-xs uppercase tracking-wide text-muted">Ordering for</p>
        <p className="truncate font-display text-lg text-ink">{customer.corporateName}</p>
      </div>
      <dl className="flex flex-wrap gap-x-6 gap-y-1 text-sm">
        {customer.customerClass && (
          <div>
            <dt className="text-xs text-muted">Class</dt>
            <dd className="text-ink">{customer.customerClass}</dd>
          </div>
        )}
        {customer.document && (
          <div>
            <dt className="text-xs text-muted">EIN</dt>
            <dd className="tabular-nums text-ink">{customer.document}</dd>
          </div>
        )}
      </dl>
    </Card>
  );
}

function AddressCard({ address, checked, onSelect }: { address: Address; checked: boolean; onSelect: () => void }) {
  const { line1, line2 } = formatAddress(address);
  return (
    <label
      className={`flex cursor-pointer gap-3 rounded-card border bg-white p-4 text-sm transition-colors ${checked ? "border-brand ring-1 ring-brand" : "border-line hover:border-brand-muted"}`}
    >
      <input type="radio" name="ship-to" checked={checked} onChange={onSelect} className="mt-1 accent-[#123c32]" />
      <span className="min-w-0">
        {address.name && <span className="block font-medium text-ink">{address.name}</span>}
        <span className="block text-body">{line1}</span>
        <span className="block text-muted">{line2}</span>
      </span>
    </label>
  );
}

function LineRow({ line, sim, loading, onQty, onRemove }: { line: CartLine; sim?: SimulatedLine; loading: boolean; onQty: (n: number) => void; onRemove: () => void }) {
  return (
    <li className="flex flex-wrap items-center gap-x-4 gap-y-2 py-3 first:pt-0 last:pb-0">
      <div className="min-w-[9rem] flex-1">
        <p className="text-sm text-ink">
          {line.color} · Size {line.size}
        </p>
        <div className="mt-1 flex flex-wrap items-center gap-2 text-xs text-muted">
          {sim ? (
            <>
              <span className="tabular-nums">{formatUsd(sim.price)} / unit</span>
              {sim.listPrice !== undefined && sim.listPrice > sim.price && <span className="text-subtle line-through">{formatUsd(sim.listPrice)}</span>}
              {sim.available ? <DcBadge dc={sim.dc} /> : <span className="font-semibold text-danger">Unavailable</span>}
            </>
          ) : loading ? (
            <Skeleton className="h-4 w-32" />
          ) : (
            <span>SKU {line.skuId}</span>
          )}
        </div>
      </div>
      <QuantityStepper value={line.quantity} onChange={onQty} label={`${line.name} ${line.color} ${line.size} quantity`} />
      <p className="w-24 text-right text-sm font-semibold tabular-nums text-ink">{sim ? formatUsd(sim.price * line.quantity) : "—"}</p>
      <button onClick={onRemove} className="text-xs text-danger hover:underline">
        Remove
      </button>
    </li>
  );
}

function Placed({ order, customer }: { order: PlacedOrder; customer: Customer }) {
  return (
    <Card className="mx-auto max-w-xl px-6 py-12 text-center">
      <CheckCircleIcon size={44} className="mx-auto text-success" />
      <h2 className="mt-4 font-display text-2xl text-ink">Order placed</h2>
      <p className="mt-2 text-sm text-muted">
        Order <span className="font-semibold text-ink">{order.orderId}</span> was placed for {customer.corporateName}.
      </p>
      {order.status && <p className="mt-1 text-xs text-muted">Status: {order.status}</p>}
      <div className="mt-6 flex flex-wrap justify-center gap-2">
        <Link href="/orders" className={btn.primary}>
          View orders
        </Link>
        <Link href="/catalog" className={btn.secondary}>
          Start another order
        </Link>
      </div>
    </Card>
  );
}

function ReviewSkeleton() {
  return (
    <div className="grid gap-6 lg:grid-cols-[1fr_360px]" aria-busy="true">
      <div className="space-y-6">
        <Skeleton className="h-20" />
        <div className="grid gap-3 sm:grid-cols-2">
          <Skeleton className="h-24" />
          <Skeleton className="h-24" />
        </div>
        <Skeleton className="h-64" />
      </div>
      <Skeleton className="h-72" />
    </div>
  );
}
