"use client";

import Link from "next/link";
import { useEffect, useMemo, useState } from "react";

import { btn, Pill } from "@/components/kit/ui";
import type { CartLine, Customer, Dc, ProductDetail, SimulatedLine, Simulation, Sku } from "@/lib/contract";
import { useCart } from "@/lib/cart/store";

import { apiFetch, ApiRequestError, formatMoney, isAbort } from "./api";
import { Dot } from "./ColorDots";
import { QtyStepper } from "./QtyStepper";

const DC_LABEL: Record<Dc, string> = { East: "East NY", West: "West CO", Unknown: "—" };

export function DcBadge({ dc }: { dc: Dc }) {
  if (dc === "Unknown") return <span className="text-xs text-subtle" aria-label="Distribution center unknown">—</span>;
  return (
    <Pill tone={dc === "East" ? "brand" : "info"}>
      <span className="sr-only">Ships from </span>
      {DC_LABEL[dc]}
    </Pill>
  );
}

function sizeOrder(a: string, b: string) {
  const x = parseFloat(a);
  const y = parseFloat(b);
  if (!Number.isNaN(x) && !Number.isNaN(y) && x !== y) return x - y;
  if (Number.isNaN(x) !== Number.isNaN(y)) return Number.isNaN(x) ? 1 : -1;
  return a.localeCompare(b, "en", { numeric: true });
}

const cellKey = (color: string, size: string) => `${color}\u0000${size}`;

/** Integer step from the case pack when it is a plain number ("6"); otherwise 1. */
function stepFrom(casePack?: string) {
  const n = casePack && /^\s*\d+\s*$/.test(casePack) ? Number(casePack) : 1;
  return n > 0 ? n : 1;
}

type SimState = { key: string; simulation?: Simulation; error?: ApiRequestError };

export function OrderGrid({ product, customer }: { product: ProductDetail; customer: Customer }) {
  const cart = useCart(customer.contractId);
  const [qty, setQty] = useState<Record<string, number>>({});
  const [sim, setSim] = useState<SimState | null>(null);
  const [toast, setToast] = useState<{ units: number; id: number } | null>(null);
  const step = stepFrom(product.casePack);

  const { colors, sizes, byCell, skuById } = useMemo(() => {
    const colorNames = [...new Set(product.skus.map((s) => s.color))];
    const known = new Map(product.colors.map((c) => [c.name, c]));
    const ordered = [
      ...product.colors.filter((c) => colorNames.includes(c.name)),
      ...colorNames.filter((n) => !known.has(n)).map((name) => ({ name }) as ProductDetail["colors"][number]),
    ];
    return {
      colors: ordered,
      sizes: [...new Set(product.skus.map((s) => s.size))].sort(sizeOrder),
      byCell: new Map(product.skus.map((s) => [cellKey(s.color, s.size), s])),
      skuById: new Map(product.skus.map((s) => [s.skuId, s])),
    };
  }, [product]);

  const lines = useMemo(
    () =>
      product.skus
        .filter((s) => s.available && (qty[s.skuId] ?? 0) > 0)
        .map((s) => ({ skuId: s.skuId, quantity: qty[s.skuId] })),
    [product.skus, qty],
  );
  const linesKey = JSON.stringify(lines);
  const units = lines.reduce((n, l) => n + l.quantity, 0);

  // Live simulation, debounced; a newer key aborts the older request.
  useEffect(() => {
    const body: { skuId: string; quantity: number }[] = JSON.parse(linesKey);
    if (!body.length) return;
    const ctrl = new AbortController();
    const t = setTimeout(() => {
      apiFetch<{ simulation: Simulation }>("/api/simulate", { method: "POST", body: JSON.stringify({ lines: body }), signal: ctrl.signal })
        .then(({ simulation }) => setSim({ key: linesKey, simulation }))
        .catch((err: unknown) => {
          if (isAbort(err)) return;
          setSim({ key: linesKey, error: err instanceof ApiRequestError ? err : new ApiRequestError("Could not price these lines.", "unknown", 0) });
        });
    }, 400);
    return () => {
      clearTimeout(t);
      ctrl.abort();
    };
  }, [linesKey]);

  // Toast auto-dismiss.
  useEffect(() => {
    if (!toast) return;
    const t = setTimeout(() => setToast(null), 7000);
    return () => clearTimeout(t);
  }, [toast]);

  const current = sim?.key === linesKey ? sim : undefined;
  const pricing = lines.length > 0 && !current;
  const simulation = current?.simulation;
  const simLine = (skuId: string): SimulatedLine | undefined => simulation?.lines.find((l) => l.skuId === skuId);
  const unavailable = simulation?.lines.filter((l) => !l.available) ?? [];

  function addToOrder() {
    if (!lines.length) return;
    for (const l of lines) {
      const sku = skuById.get(l.skuId) as Sku;
      const line: CartLine = {
        skuId: sku.skuId,
        productId: product.productId,
        name: product.name,
        color: sku.color,
        size: sku.size,
        image: sku.image ?? product.image ?? product.images[0],
        quantity: l.quantity,
      };
      cart.add(line);
    }
    setToast({ units, id: Date.now() });
    setQty({});
  }

  return (
    <section aria-labelledby="order-grid-title" className="mt-10">
      <div className="mb-3 flex flex-wrap items-end justify-between gap-2">
        <div>
          <h2 id="order-grid-title" className="font-display text-xl font-medium text-ink">
            Order by color and size
          </h2>
          <p className="text-sm text-muted">
            US sizes. Use the arrow keys in a cell to step{step > 1 ? ` by ${step}` : ""}.
          </p>
        </div>
        {cart.count > 0 && (
          <Link href="/cart" className={btn.ghost}>
            {cart.count} {cart.count === 1 ? "unit" : "units"} in this order
          </Link>
        )}
      </div>

      {colors.length === 0 || sizes.length === 0 ? (
        <p className="rounded-card border border-line bg-white p-6 text-sm text-muted">This product has no sizes to order.</p>
      ) : (
        <div className="overflow-x-auto rounded-card border border-line bg-white">
          <table className="w-full border-collapse text-sm">
            <caption className="sr-only">Quantity per color (rows) and US size (columns)</caption>
            <thead>
              <tr>
                <th scope="col" className="sticky left-0 z-10 bg-panel px-3 py-2.5 text-left text-xs font-medium uppercase tracking-wider text-muted">
                  Color
                </th>
                {sizes.map((s) => (
                  <th key={s} scope="col" className="bg-panel px-1.5 py-2.5 text-center text-xs font-medium uppercase tracking-wider text-muted">
                    {s}
                  </th>
                ))}
              </tr>
            </thead>
            <tbody>
              {colors.map((c) => (
                <tr key={c.name} className="border-t border-line">
                  <th scope="row" className="sticky left-0 z-10 bg-white px-3 py-2 text-left font-medium text-ink">
                    <span className="flex min-w-[7.5rem] items-center gap-2">
                      <Dot color={c} size={20} />
                      <span className="leading-tight">{c.name}</span>
                    </span>
                  </th>
                  {sizes.map((size) => {
                    const sku = byCell.get(cellKey(c.name, size));
                    return (
                      <td key={size} className="px-1 py-2 text-center">
                        {sku ? (
                          <QtyStepper
                            label={`${c.name}, size ${size}, quantity${sku.available ? "" : " (unavailable)"}`}
                            value={sku.available ? (qty[sku.skuId] ?? 0) : 0}
                            step={step}
                            disabled={!sku.available}
                            onChange={(n) => setQty((m) => ({ ...m, [sku.skuId]: n }))}
                          />
                        ) : (
                          <span className="text-subtle" aria-label="Not offered">
                            ·
                          </span>
                        )}
                      </td>
                    );
                  })}
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      )}

      {lines.length > 0 && (
        <div className="mt-6 rounded-card border border-line bg-white">
          <div className="flex items-center justify-between border-b border-line px-4 py-3">
            <h3 className="font-display text-base font-medium text-ink">Lines</h3>
            <span aria-live="polite" className="text-xs text-muted">
              {pricing ? "Updating prices…" : current?.error ? "" : "Prices from the customer's contract"}
            </span>
          </div>
          {current?.error && (
            <p role="alert" className="border-b border-line bg-danger-bg px-4 py-2.5 text-sm text-danger">
              Couldn&apos;t price these lines: {current.error.message}
            </p>
          )}
          <div className="overflow-x-auto">
            <table className="data">
              <thead>
                <tr>
                  <th scope="col">Color</th>
                  <th scope="col">Size</th>
                  <th scope="col" className="text-right">
                    Qty
                  </th>
                  <th scope="col" className="text-right">
                    Unit price
                  </th>
                  <th scope="col" className="text-right">
                    Line total
                  </th>
                  <th scope="col">Ships from</th>
                </tr>
              </thead>
              <tbody className={pricing ? "opacity-60 transition-opacity" : undefined}>
                {lines.map((l) => {
                  const sku = skuById.get(l.skuId) as Sku;
                  const s = simLine(l.skuId);
                  return (
                    <tr key={l.skuId}>
                      <td className="whitespace-nowrap text-ink">{sku.color}</td>
                      <td>{sku.size}</td>
                      <td className="text-right tabular-nums">{l.quantity}</td>
                      <td className="whitespace-nowrap text-right tabular-nums">
                        {s ? (
                          <>
                            {formatMoney(s.price)}
                            {s.listPrice !== undefined && s.listPrice > s.price && (
                              <span className="ml-1.5 text-xs text-subtle line-through">{formatMoney(s.listPrice)}</span>
                            )}
                          </>
                        ) : (
                          <span className="text-subtle">—</span>
                        )}
                      </td>
                      <td className="whitespace-nowrap text-right font-medium tabular-nums text-ink">{s ? formatMoney(s.price * s.quantity) : <span className="text-subtle">—</span>}</td>
                      <td className="whitespace-nowrap">
                        {s ? (
                          <span className="flex items-center gap-2">
                            <DcBadge dc={s.dc} />
                            {!s.available && <Pill tone="danger">Unavailable</Pill>}
                          </span>
                        ) : (
                          <span className="text-subtle">—</span>
                        )}
                      </td>
                    </tr>
                  );
                })}
              </tbody>
            </table>
          </div>
          <div className="flex flex-col gap-4 bg-panel px-4 py-4 md:flex-row md:items-center md:justify-between">
            <dl className="grid grid-cols-[auto_auto] gap-x-6 gap-y-1 text-sm">
              <dt className="text-muted">Units</dt>
              <dd className="text-right font-medium tabular-nums text-ink">{units}</dd>
              {simulation && (
                <>
                  <dt className="text-muted">Subtotal</dt>
                  <dd className="text-right tabular-nums text-ink">{formatMoney(simulation.subtotal)}</dd>
                  <dt className="text-muted">Shipping</dt>
                  <dd className="text-right tabular-nums text-ink">{formatMoney(simulation.shipping)}</dd>
                  <dt className="font-medium text-ink">Total</dt>
                  <dd className="text-right font-semibold tabular-nums text-ink">{formatMoney(simulation.total)}</dd>
                </>
              )}
            </dl>
            <div className="flex flex-col items-stretch gap-2 md:items-end">
              <div className="flex flex-wrap gap-2">
                <button type="button" onClick={() => setQty({})} className={btn.secondary}>
                  Clear
                </button>
                <button type="button" onClick={addToOrder} disabled={unavailable.length > 0} className={btn.primary}>
                  Add {units} {units === 1 ? "unit" : "units"} to order
                </button>
              </div>
              {unavailable.length > 0 && <p className="text-xs text-danger">Remove the unavailable lines to add to the order.</p>}
            </div>
          </div>
        </div>
      )}

      {toast && (
        <div
          key={toast.id}
          role="status"
          className="fixed inset-x-4 bottom-4 z-50 mx-auto flex max-w-md items-center justify-between gap-4 rounded-lg bg-brand-deep px-4 py-3 text-sm text-white shadow-lg"
        >
          <span>
            Added {toast.units} {toast.units === 1 ? "unit" : "units"} to {customer.corporateName}&apos;s order.
          </span>
          <span className="flex shrink-0 items-center gap-3">
            <Link href="/cart" className="font-semibold text-amber underline-offset-2 hover:underline">
              View order
            </Link>
            <button type="button" onClick={() => setToast(null)} aria-label="Dismiss" className="text-white/70 hover:text-white">
              ×
            </button>
          </span>
        </div>
      )}
    </section>
  );
}
