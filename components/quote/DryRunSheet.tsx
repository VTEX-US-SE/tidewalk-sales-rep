"use client";

import { useEffect, useRef } from "react";

import { CloseIcon } from "@/components/kit/icons";
import { btn } from "@/components/kit/ui";

/**
 * Shows a dry-run payload: the exact Quotes API calls, nothing sent to VTEX yet.
 * With `onConfirm` and writes enabled on the server (`placementEnabled`), it also offers the real call.
 */
export function DryRunSheet({
  title,
  payload,
  onClose,
  onConfirm,
  confirmLabel = "Confirm",
  busy = false,
}: {
  title: string;
  payload: unknown;
  onClose: () => void;
  onConfirm?: () => void;
  confirmLabel?: string;
  busy?: boolean;
}) {
  const enabled = !!payload && typeof payload === "object" && (payload as { placementEnabled?: unknown }).placementEnabled === true;
  const ref = useRef<HTMLDialogElement>(null);

  useEffect(() => {
    const d = ref.current;
    if (d && !d.open) d.showModal();
  }, []);

  return (
    <dialog
      ref={ref}
      aria-labelledby="dry-run-title"
      onCancel={(e) => {
        e.preventDefault();
        if (!busy) onClose();
      }}
      className="m-0 mt-auto max-h-[92vh] w-full max-w-none rounded-t-2xl bg-white p-0 backdrop:bg-black/40 sm:m-auto sm:max-w-2xl sm:rounded-card"
    >
      <div className="flex items-center justify-between border-b border-line px-5 py-4">
        <h2 id="dry-run-title" className="font-display text-xl text-ink">
          {title}
        </h2>
        <button aria-label="Close" onClick={onClose} disabled={busy} className="text-muted hover:text-ink disabled:opacity-40">
          <CloseIcon size={20} />
        </button>
      </div>
      <div className="space-y-3 px-5 py-4 text-sm">
        {enabled && onConfirm ? (
          <p className="rounded-md bg-brand-tint px-3 py-2 text-brand">Review the calls below. Nothing is sent to VTEX until you confirm.</p>
        ) : (
          <p className="rounded-md bg-amber/20 px-3 py-2 text-brand-deep">
            Dry run: nothing was sent to VTEX. Writes are off until <code className="font-mono text-xs">ORDER_PLACEMENT_ENABLED=true</code>.
          </p>
        )}
        <pre className="max-h-[55vh] overflow-auto rounded-md bg-panel p-3 font-mono text-xs leading-relaxed text-ink">{JSON.stringify(payload, null, 2)}</pre>
      </div>
      <div className="flex justify-end gap-2 border-t border-line px-5 py-4">
        <button className={btn.secondary} onClick={onClose} disabled={busy}>
          {enabled && onConfirm ? "Cancel" : "Close"}
        </button>
        {enabled && onConfirm && (
          <button className={btn.primary} onClick={onConfirm} disabled={busy}>
            {busy ? "Sending…" : confirmLabel}
          </button>
        )}
      </div>
    </dialog>
  );
}
