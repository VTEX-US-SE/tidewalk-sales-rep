"use client";

import { useEffect, useRef } from "react";

import { CloseIcon } from "@/components/kit/icons";
import { btn } from "@/components/kit/ui";

/** Shows a dry-run payload: the exact Quotes API calls, nothing sent to VTEX. */
export function DryRunSheet({ title, payload, onClose }: { title: string; payload: unknown; onClose: () => void }) {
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
        onClose();
      }}
      className="m-0 mt-auto max-h-[92vh] w-full max-w-none rounded-t-2xl bg-white p-0 backdrop:bg-black/40 sm:m-auto sm:max-w-2xl sm:rounded-card"
    >
      <div className="flex items-center justify-between border-b border-line px-5 py-4">
        <h2 id="dry-run-title" className="font-display text-xl text-ink">
          {title}
        </h2>
        <button aria-label="Close" onClick={onClose} className="text-muted hover:text-ink">
          <CloseIcon size={20} />
        </button>
      </div>
      <div className="space-y-3 px-5 py-4 text-sm">
        <p className="rounded-md bg-amber/20 px-3 py-2 text-brand-deep">
          Dry run: nothing was sent to VTEX. Writes are off until <code className="font-mono text-xs">ORDER_PLACEMENT_ENABLED=true</code>.
        </p>
        <pre className="max-h-[55vh] overflow-auto rounded-md bg-panel p-3 font-mono text-xs leading-relaxed text-ink">{JSON.stringify(payload, null, 2)}</pre>
      </div>
      <div className="flex justify-end border-t border-line px-5 py-4">
        <button className={btn.secondary} onClick={onClose}>
          Close
        </button>
      </div>
    </dialog>
  );
}
