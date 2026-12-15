import type { ReactNode } from "react";

import { MinusIcon, PlusIcon } from "@/components/kit/icons";
import type { Dc } from "@/lib/contract";

import { DC_LABEL } from "./format";

export function QuantityStepper({ value, onChange, min = 1, label = "Quantity", disabled }: { value: number; onChange: (n: number) => void; min?: number; label?: string; disabled?: boolean }) {
  return (
    <div className="inline-flex h-10 items-center rounded-full border border-[#ccc] bg-white">
      <button
        type="button"
        aria-label={`Decrease ${label}`}
        onClick={() => onChange(Math.max(min, value - 1))}
        disabled={disabled || value <= min}
        className="grid h-10 w-9 place-items-center text-ink hover:text-brand disabled:opacity-40"
      >
        <MinusIcon size={16} />
      </button>
      <input
        aria-label={label}
        inputMode="numeric"
        value={value}
        disabled={disabled}
        onChange={(e) => {
          const n = Number(e.target.value.replace(/\D/g, ""));
          if (n >= min) onChange(n);
        }}
        className="w-12 bg-transparent text-center text-sm font-medium text-ink focus:outline-none"
      />
      <button type="button" aria-label={`Increase ${label}`} onClick={() => onChange(value + 1)} disabled={disabled} className="grid h-10 w-9 place-items-center text-ink hover:text-brand disabled:opacity-40">
        <PlusIcon size={16} />
      </button>
    </div>
  );
}

const DC_TONE: Record<Dc, string> = {
  East: "bg-[#ebf2fa] text-[#1b4f89]",
  West: "bg-warning-bg text-warning",
  Unknown: "bg-panel text-muted",
};

export function DcBadge({ dc }: { dc: Dc }) {
  return <span className={`inline-flex items-center whitespace-nowrap rounded-full px-2 py-0.5 text-[11px] font-semibold uppercase tracking-wide ${DC_TONE[dc]}`}>{DC_LABEL[dc]}</span>;
}

export function Alert({ tone = "danger", title, children, action }: { tone?: "danger" | "warning" | "success"; title?: string; children?: ReactNode; action?: ReactNode }) {
  const cls = { danger: "border-danger/30 bg-danger-bg text-danger", warning: "border-warning/30 bg-warning-bg text-warning", success: "border-success/30 bg-success-bg text-success" }[tone];
  return (
    <div role={tone === "danger" ? "alert" : "status"} className={`rounded-card border p-4 text-sm ${cls}`}>
      {title && <p className="font-semibold">{title}</p>}
      {children && <div className={title ? "mt-1" : ""}>{children}</div>}
      {action && <div className="mt-3">{action}</div>}
    </div>
  );
}

export function SummaryRow({ label, value, strong }: { label: ReactNode; value: ReactNode; strong?: boolean }) {
  return (
    <div className={`flex justify-between gap-4 ${strong ? "border-t border-line pt-3 text-base font-semibold text-ink" : ""}`}>
      <dt className={strong ? "" : "text-muted"}>{label}</dt>
      <dd className="tabular-nums">{value}</dd>
    </div>
  );
}
