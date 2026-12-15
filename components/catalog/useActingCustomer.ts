"use client";

import { useEffect, useState } from "react";

import type { Customer } from "@/lib/contract";

import { ApiRequestError, fetchActingCustomer, isAbort } from "./api";

export type ActingState =
  | { status: "loading" }
  | { status: "ready"; customer: Customer | null }
  | { status: "error"; error: ApiRequestError };

/** The customer the rep is acting for (GET /api/acting-as). */
export function useActingCustomer(): ActingState {
  const [state, setState] = useState<ActingState>({ status: "loading" });
  useEffect(() => {
    const ctrl = new AbortController();
    fetchActingCustomer(ctrl.signal)
      .then((customer) => setState({ status: "ready", customer }))
      .catch((err: unknown) => {
        if (isAbort(err)) return;
        setState({ status: "error", error: err instanceof ApiRequestError ? err : new ApiRequestError("Something went wrong.", "unknown", 0) });
      });
    return () => ctrl.abort();
  }, []);
  return state;
}
