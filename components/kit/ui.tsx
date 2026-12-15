import Link from "next/link";
import type { ReactNode } from "react";

import { ChevronRight, HomeIcon } from "./icons";

export const btn = {
  primary:
    "inline-flex items-center justify-center gap-2 rounded-lg bg-brand px-5 py-2.5 text-sm font-medium text-white transition-colors hover:bg-brand-hover disabled:cursor-not-allowed disabled:bg-line disabled:text-subtle",
  secondary:
    "inline-flex items-center justify-center gap-2 rounded-lg border border-[#ccc] bg-white px-5 py-2.5 text-sm font-medium text-ink transition-colors hover:border-brand hover:text-brand disabled:cursor-not-allowed disabled:opacity-50",
  amber:
    "inline-flex items-center justify-center gap-2 rounded-full bg-amber px-6 py-2.5 text-sm font-semibold text-brand-deep transition-colors hover:bg-amber-dark",
  ghost: "inline-flex items-center gap-1 text-sm font-medium text-brand underline-offset-2 hover:underline",
  danger:
    "inline-flex items-center justify-center gap-2 rounded-lg border border-danger/40 bg-white px-5 py-2.5 text-sm font-medium text-danger hover:bg-danger-bg disabled:opacity-50",
};

export function Breadcrumb({ items }: { items: { label: string; href?: string }[] }) {
  return (
    <nav aria-label="Breadcrumb" className="flex flex-wrap items-center gap-2 py-5 text-sm text-muted">
      <Link href="/" aria-label="Home" className="hover:text-brand">
        <HomeIcon size={16} />
      </Link>
      {items.map((it, i) => (
        <span key={i} className="flex items-center gap-2">
          <ChevronRight size={14} className="text-subtle" />
          {it.href ? (
            <Link href={it.href} className="hover:text-brand">
              {it.label}
            </Link>
          ) : (
            <span className="text-ink">{it.label}</span>
          )}
        </span>
      ))}
    </nav>
  );
}

export function PageHeader({ title, description, actions, eyebrow }: { title: string; description?: ReactNode; actions?: ReactNode; eyebrow?: string }) {
  return (
    <div className="mb-6 flex flex-col gap-4 md:flex-row md:items-end md:justify-between">
      <div>
        {eyebrow && <p className="eyebrow mb-2 text-brand-hover">{eyebrow}</p>}
        <h1 className="font-display text-3xl font-medium text-ink">{title}</h1>
        {description && <p className="mt-1.5 max-w-2xl text-sm text-muted">{description}</p>}
      </div>
      {actions && <div className="flex flex-wrap gap-2">{actions}</div>}
    </div>
  );
}

export function Card({ children, className = "" }: { children: ReactNode; className?: string }) {
  return <div className={`rounded-card border border-line bg-white ${className}`}>{children}</div>;
}

const TONES = {
  neutral: "bg-panel text-body",
  brand: "bg-brand-tint text-brand",
  success: "bg-success-bg text-success",
  warning: "bg-warning-bg text-warning",
  danger: "bg-danger-bg text-danger",
  info: "bg-[#ebf2fa] text-[#1b4f89]",
};
export type Tone = keyof typeof TONES;

export function Pill({ tone = "neutral", children }: { tone?: Tone; children: ReactNode }) {
  return <span className={`inline-flex items-center rounded-full px-2.5 py-0.5 text-xs font-medium ${TONES[tone]}`}>{children}</span>;
}

export function EmptyState({ title, children, action }: { title: string; children?: ReactNode; action?: ReactNode }) {
  return (
    <Card className="px-6 py-14 text-center">
      <p className="font-display text-xl text-ink">{title}</p>
      {children && <div className="mx-auto mt-2 max-w-md text-sm text-muted">{children}</div>}
      {action && <div className="mt-5">{action}</div>}
    </Card>
  );
}

export function Skeleton({ className = "" }: { className?: string }) {
  return <div className={`animate-pulse rounded-md bg-line/70 ${className}`} />;
}

export function PageSkeleton() {
  return (
    <div className="container-store py-8">
      <Skeleton className="mb-3 h-4 w-40" />
      <Skeleton className="mb-8 h-9 w-72" />
      <div className="grid gap-4 md:grid-cols-3">
        {Array.from({ length: 6 }, (_, i) => (
          <Skeleton key={i} className="h-40" />
        ))}
      </div>
    </div>
  );
}

/** Quote / order status → pill tone. */
export function statusTone(status: string): Tone {
  const s = status.toLowerCase();
  if (/declin|cancel|denied|expired|invalid/.test(s)) return "danger";
  if (/approv|invoiced|deliver|convert|reviewed|ready|success/.test(s)) return "success";
  if (/pending|waiting|request|review|authoriz|handling/.test(s)) return "warning";
  if (/draft/.test(s)) return "neutral";
  return "info";
}
