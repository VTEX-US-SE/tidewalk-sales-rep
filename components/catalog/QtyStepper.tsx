"use client";

import { MinusIcon, PlusIcon } from "@/components/kit/icons";

const MAX = 99999;

/**
 * Compact quantity stepper for the order grid. Arrow Up/Down step, Page Up/Down step by 10,
 * Home clears. The +/- buttons are pointer helpers; keyboard users stay on the input.
 */
export function QtyStepper({
  value,
  onChange,
  label,
  step = 1,
  disabled = false,
}: {
  value: number;
  onChange: (n: number) => void;
  label: string;
  step?: number;
  disabled?: boolean;
}) {
  const set = (n: number) => onChange(Math.max(0, Math.min(MAX, Math.floor(n))));
  return (
    <div
      className={`inline-flex h-9 items-center rounded-full border bg-white ${
        disabled ? "border-line bg-panel opacity-60" : value > 0 ? "border-brand ring-1 ring-brand" : "border-[#ccc]"
      }`}
    >
      <button
        type="button"
        tabIndex={-1}
        aria-hidden="true"
        disabled={disabled || value <= 0}
        onClick={() => set(value - step)}
        className="grid h-9 w-7 place-items-center text-ink hover:text-brand disabled:opacity-30"
      >
        <MinusIcon size={14} />
      </button>
      <input
        type="text"
        inputMode="numeric"
        pattern="[0-9]*"
        role="spinbutton"
        aria-label={label}
        aria-valuemin={0}
        aria-valuemax={MAX}
        aria-valuenow={value}
        disabled={disabled}
        value={value === 0 ? "" : String(value)}
        placeholder={disabled ? "–" : "0"}
        onChange={(e) => set(Number(e.target.value.replace(/\D/g, "")) || 0)}
        onBlur={() => step > 1 && value > 0 && set(Math.ceil(value / step) * step)}
        onKeyDown={(e) => {
          const delta = { ArrowUp: step, ArrowDown: -step, PageUp: step * 10, PageDown: -step * 10 }[e.key];
          if (delta !== undefined) {
            e.preventDefault();
            set(value + delta);
          } else if (e.key === "Home") {
            e.preventDefault();
            set(0);
          }
        }}
        className="w-10 bg-transparent text-center text-sm font-medium tabular-nums text-ink placeholder:text-subtle focus:outline-none disabled:cursor-not-allowed"
      />
      <button
        type="button"
        tabIndex={-1}
        aria-hidden="true"
        disabled={disabled}
        onClick={() => set(value + step)}
        className="grid h-9 w-7 place-items-center text-ink hover:text-brand disabled:opacity-30"
      >
        <PlusIcon size={14} />
      </button>
    </div>
  );
}
