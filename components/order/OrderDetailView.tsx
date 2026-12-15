"use client";

import Link from "next/link";
import { useParams, useRouter } from "next/navigation";
import { useEffect, useState, type ReactNode } from "react";

import { BoxIcon, CheckCircleIcon, TruckIcon } from "@/components/kit/icons";
import { Breadcrumb, btn, Card, Pill, Skeleton, statusTone } from "@/components/kit/ui";
import { useCart } from "@/lib/cart/store";
import type { OrderDetail, OrderLine, OrderPackage, OrderTimelineStep } from "@/lib/contract";

import { api, formatAddress, formatDate, formatUsd, RequestError } from "./format";
import { Alert, DcBadge, SummaryRow } from "./parts";

type State = { status: "loading" } | { status: "error"; message: string; code?: string; httpStatus?: number } | { status: "ready"; order: OrderDetail };

/** One order of the acting customer: status, items, shipping, tracking and invoices, and Reorder. */
export function OrderDetailView() {
  const params = useParams<{ orderId: string }>();
  const orderId = decodeURIComponent(params.orderId ?? "");
  const [state, setState] = useState<State>({ status: "loading" });
  const [attempt, setAttempt] = useState(0);

  useEffect(() => {
    let alive = true;
    api<{ order: OrderDetail }>(`/api/orders/${encodeURIComponent(orderId)}`)
      .then((r) => alive && setState({ status: "ready", order: r.order }))
      .catch((e: unknown) => {
        if (!alive) return;
        if (e instanceof RequestError) setState({ status: "error", message: e.message, code: e.code, httpStatus: e.status });
        else setState({ status: "error", message: e instanceof Error ? e.message : "Could not load the order." });
      });
    return () => {
      alive = false;
    };
  }, [orderId, attempt]);

  return (
    <div className="container-store pb-10">
      <Breadcrumb items={[{ label: "Orders", href: "/orders" }, { label: orderId || "Order" }]} />
      {state.status === "loading" && <DetailSkeleton />}
      {state.status === "error" && (
        <Alert
          title={state.httpStatus === 404 ? "Order not found" : state.httpStatus === 409 ? "No customer selected" : "Couldn't load the order"}
          action={
            state.httpStatus === 409 ? (
              <Link href="/customers" className={btn.secondary}>
                Choose a customer
              </Link>
            ) : state.httpStatus === 404 ? (
              <Link href="/orders" className={btn.secondary}>
                Back to orders
              </Link>
            ) : (
              <button
                className={btn.secondary}
                onClick={() => {
                  setState({ status: "loading" });
                  setAttempt((n) => n + 1);
                }}
              >
                Try again
              </button>
            )
          }
        >
          {state.message}
        </Alert>
      )}
      {state.status === "ready" && <Detail order={state.order} />}
    </div>
  );
}

function Detail({ order }: { order: OrderDetail }) {
  const router = useRouter();
  const cart = useCart(order.contractId);
  const reorderable = order.lines.filter((l) => l.reorderable);
  const skipped = order.lines.length - reorderable.length;
  const units = order.lines.reduce((n, l) => n + l.quantity, 0);

  function reorder() {
    for (const l of reorderable) {
      cart.add({ skuId: l.skuId, productId: l.productId, name: l.name, color: l.color ?? "", size: l.size ?? "", image: l.image, quantity: l.quantity });
    }
    router.push("/cart");
  }

  return (
    <>
      <div className="mb-6 flex flex-col gap-4 md:flex-row md:items-end md:justify-between">
        <div>
          <p className="eyebrow mb-2 text-brand-hover">Order</p>
          <h1 className="font-display text-3xl font-medium text-ink">{order.orderId}</h1>
          <div className="mt-2 flex flex-wrap items-center gap-2 text-sm text-muted">
            <Pill tone={statusTone(order.status)}>{order.statusLabel}</Pill>
            <span className="tabular-nums">Placed {formatDate(order.createdAt)}</span>
            {order.placedByRep && <span>· Placed by {order.placedByRep}</span>}
          </div>
        </div>
        <div className="flex flex-col items-stretch gap-1 md:items-end">
          <button onClick={reorder} disabled={!reorderable.length} className={btn.primary}>
            Reorder
          </button>
          {skipped > 0 && (
            <p className="max-w-xs text-xs text-muted md:text-right">
              {reorderable.length ? `${skipped} of ${order.lines.length} items are` : "These items are"} no longer sold to this customer and won&apos;t be added.
            </p>
          )}
        </div>
      </div>

      <Timeline steps={order.timeline} />

      <div className="mt-6 grid gap-6 lg:grid-cols-[1fr_360px]">
        <div className="min-w-0 space-y-6">
          <section aria-labelledby="items">
            <h2 id="items" className="mb-3 font-display text-lg text-ink">
              Items <span className="text-sm text-muted">({units.toLocaleString("en-US")} units)</span>
            </h2>
            {order.lines.length ? (
              <Card>
                <ul>
                  {order.lines.map((l, i) => (
                    <LineRow key={`${l.skuId}-${i}`} line={l} />
                  ))}
                </ul>
              </Card>
            ) : (
              <Card className="p-4 text-sm text-muted">VTEX returned no items for this order.</Card>
            )}
          </section>

          <section aria-labelledby="packages">
            <h2 id="packages" className="mb-3 flex items-center gap-2 font-display text-lg text-ink">
              <TruckIcon size={18} className="text-brand" /> Shipments and invoices
            </h2>
            {order.packages.length ? (
              <div className="space-y-3">
                {order.packages.map((p, i) => (
                  <PackageCard key={i} pkg={p} index={i} count={order.packages.length} />
                ))}
              </div>
            ) : (
              <Card className="flex items-start gap-3 p-4 text-sm">
                <BoxIcon size={18} className="mt-0.5 shrink-0 text-muted" />
                <div>
                  <p className="font-medium text-ink">Not invoiced yet</p>
                  <p className="mt-0.5 text-muted">Tracking and the invoice show up here once the order is invoiced in VTEX.</p>
                </div>
              </Card>
            )}
          </section>
        </div>

        <aside className="space-y-4 lg:sticky lg:top-6 lg:self-start">
          <Card className="p-5">
            <h2 className="font-display text-lg text-ink">Summary</h2>
            <dl className="mt-4 space-y-2 text-sm">
              <SummaryRow label="Items" value={formatUsd(order.totals.items)} />
              {order.totals.discounts !== 0 && <SummaryRow label="Discounts" value={formatUsd(order.totals.discounts)} />}
              <SummaryRow label="Shipping" value={order.totals.shipping ? formatUsd(order.totals.shipping) : "Free"} />
              {order.totals.tax !== 0 && <SummaryRow label="Tax" value={formatUsd(order.totals.tax)} />}
              <SummaryRow strong label="Total" value={formatUsd(order.totals.total)} />
            </dl>
          </Card>

          <Card className="p-5 text-sm">
            <h2 className="font-display text-lg text-ink">Ship to</h2>
            {order.shipTo ? (
              <div className="mt-3">
                {order.shipTo.receiverName && <p className="font-medium text-ink">{order.shipTo.receiverName}</p>}
                <ShipToLines shipTo={order.shipTo} />
              </div>
            ) : (
              <p className="mt-3 text-muted">No shipping address on this order.</p>
            )}
          </Card>

          <Card className="p-5 text-sm">
            <h2 className="font-display text-lg text-ink">PO and notes</h2>
            {order.poNumber || order.note ? (
              <dl className="mt-3 space-y-3">
                {order.poNumber && (
                  <div>
                    <dt className="text-xs uppercase tracking-wide text-muted">PO number</dt>
                    <dd className="mt-0.5 text-ink">{order.poNumber}</dd>
                  </div>
                )}
                {order.note && (
                  <div>
                    <dt className="text-xs uppercase tracking-wide text-muted">Note</dt>
                    <dd className="mt-0.5 whitespace-pre-line text-ink">{order.note}</dd>
                  </div>
                )}
              </dl>
            ) : (
              <p className="mt-3 text-muted">No PO number or note on this order.</p>
            )}
          </Card>
        </aside>
      </div>
    </>
  );
}

function ShipToLines({ shipTo }: { shipTo: NonNullable<OrderDetail["shipTo"]> }) {
  const { line1, line2 } = formatAddress({ ...shipTo, id: "" });
  return (
    <>
      <p className="text-body">{line1}</p>
      <p className="text-muted">{line2}</p>
    </>
  );
}

function Timeline({ steps }: { steps: OrderTimelineStep[] }) {
  return (
    <Card className="p-4 sm:p-5">
      <h2 className="sr-only">Status</h2>
      <ol className="grid gap-4 sm:auto-cols-fr sm:grid-flow-col sm:gap-2">
        {steps.map((s) => {
          const canceled = s.stage === "canceled";
          const dot = canceled
            ? "border-danger bg-danger text-white"
            : s.state === "done"
              ? "border-brand bg-brand text-white"
              : s.state === "current"
                ? "border-brand bg-brand-tint text-brand"
                : "border-line bg-white text-subtle";
          return (
            <li key={s.stage} aria-current={s.state === "current" ? "step" : undefined} className="flex items-center gap-3 sm:flex-col sm:items-start">
              <div className="flex items-center gap-2 sm:w-full">
                <span className={`grid h-7 w-7 shrink-0 place-items-center rounded-full border-2 ${dot}`}>
                  {s.state === "done" ? <CheckCircleIcon size={14} /> : <span className="h-2 w-2 rounded-full bg-current" />}
                </span>
                <span aria-hidden className={`hidden h-0.5 flex-1 sm:block ${s.state === "done" ? "bg-brand" : "bg-line"}`} />
              </div>
              <div>
                <p className={`text-sm font-medium ${canceled ? "text-danger" : s.state === "upcoming" ? "text-subtle" : "text-ink"}`}>{s.label}</p>
                <p className="text-xs tabular-nums text-muted">{s.date ? formatDate(s.date) : s.state === "upcoming" ? "Pending" : "—"}</p>
              </div>
            </li>
          );
        })}
      </ol>
    </Card>
  );
}

function LineRow({ line }: { line: OrderLine }) {
  const variant = [line.color, line.size ? `Size ${line.size}` : null].filter(Boolean).join(" · ");
  return (
    <li className="flex gap-4 border-b border-line p-4 last:border-0">
      <div className="h-16 w-16 shrink-0 overflow-hidden rounded-md bg-[#f4f1ea] sm:h-20 sm:w-20">
        {line.image && (
          // eslint-disable-next-line @next/next/no-img-element
          <img src={line.image.replace(/^http:/, "https:")} alt="" className="h-full w-full object-contain p-1" />
        )}
      </div>
      <div className="min-w-0 flex-1">
        <div className="flex flex-wrap items-start justify-between gap-x-4 gap-y-1">
          <div className="min-w-0">
            <p className="font-medium text-ink">{line.name}</p>
            {variant && <p className="text-sm text-body">{variant}</p>}
          </div>
          <p className="text-right text-sm font-semibold tabular-nums text-ink">{formatUsd(line.total)}</p>
        </div>
        <p className="mt-1 text-xs tabular-nums text-muted">
          {line.quantity.toLocaleString("en-US")} × {formatUsd(line.price)}
          {line.listPrice !== undefined && <span className="ml-1 text-subtle line-through">{formatUsd(line.listPrice)}</span>}
        </p>
        <div className="mt-2 flex flex-wrap items-center gap-2 text-xs text-muted">
          <DcBadge dc={line.dc} />
          {line.shipsFrom && <span>{line.shipsFrom}</span>}
          {line.shippingEstimateDate && <span className="tabular-nums">· Est. delivery {formatDate(line.shippingEstimateDate)}</span>}
          {!line.reorderable && <span className="font-medium text-warning">· Not in this customer&apos;s catalog</span>}
        </div>
      </div>
    </li>
  );
}

function PackageCard({ pkg, index, count }: { pkg: OrderPackage; index: number; count: number }) {
  return (
    <Card className="p-4 text-sm">
      <div className="flex flex-wrap items-center justify-between gap-2">
        <p className="font-medium text-ink">{count > 1 ? `Package ${index + 1} of ${count}` : "Package"}</p>
        {pkg.deliveredAt ? <Pill tone="success">Delivered {formatDate(pkg.deliveredAt)}</Pill> : pkg.trackingNumber ? <Pill tone="info">In transit</Pill> : <Pill tone="warning">Awaiting tracking</Pill>}
      </div>
      <dl className="mt-3 grid gap-3 sm:grid-cols-2">
        <Field label="Courier">{pkg.courier ?? "—"}</Field>
        <Field label="Tracking">
          {pkg.trackingNumber ? (
            pkg.trackingUrl ? (
              <a href={pkg.trackingUrl} target="_blank" rel="noopener noreferrer" className={btn.ghost}>
                {pkg.trackingNumber}
              </a>
            ) : (
              pkg.trackingNumber
            )
          ) : pkg.trackingUrl ? (
            <a href={pkg.trackingUrl} target="_blank" rel="noopener noreferrer" className={btn.ghost}>
              Track shipment
            </a>
          ) : (
            "Not sent yet"
          )}
        </Field>
        <Field label="Invoice">
          {pkg.invoiceNumber ? (
            pkg.invoiceUrl ? (
              <a href={pkg.invoiceUrl} target="_blank" rel="noopener noreferrer" className={btn.ghost}>
                {pkg.invoiceNumber}
              </a>
            ) : (
              pkg.invoiceNumber
            )
          ) : (
            "—"
          )}
          {pkg.invoiceValue !== undefined && <span className="ml-1 text-muted">({formatUsd(pkg.invoiceValue)})</span>}
        </Field>
        <Field label="Issued">{pkg.issuanceDate ? formatDate(pkg.issuanceDate) : "—"}</Field>
      </dl>
      {pkg.items.length > 0 && (
        <ul className="mt-3 border-t border-line pt-3 text-xs text-muted">
          {pkg.items.map((it, i) => (
            <li key={`${it.skuId}-${i}`}>
              {it.quantity.toLocaleString("en-US")} × {it.name}
            </li>
          ))}
        </ul>
      )}
    </Card>
  );
}

function Field({ label, children }: { label: string; children: ReactNode }) {
  return (
    <div>
      <dt className="text-xs uppercase tracking-wide text-muted">{label}</dt>
      <dd className="mt-0.5 text-ink">{children}</dd>
    </div>
  );
}

function DetailSkeleton() {
  return (
    <div className="space-y-6" aria-busy="true">
      <Skeleton className="h-16 w-72" />
      <Skeleton className="h-20" />
      <div className="grid gap-6 lg:grid-cols-[1fr_360px]">
        <Skeleton className="h-72" />
        <Skeleton className="h-72" />
      </div>
    </div>
  );
}
