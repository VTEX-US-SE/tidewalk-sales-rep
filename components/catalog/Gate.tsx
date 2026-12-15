import Link from "next/link";

import { btn, EmptyState } from "@/components/kit/ui";

import type { ApiRequestError } from "./api";

export function PickCustomer() {
  return (
    <EmptyState
      title="Pick a customer first"
      action={
        <Link href="/customers" className={btn.primary}>
          Choose a customer
        </Link>
      }
    >
      The catalog, prices and stock depend on the customer&apos;s contract. Choose who you are ordering for.
    </EmptyState>
  );
}

/** Error state for a failed API call; routes auth and customer problems to the right page. */
export function ApiErrorState({ error, onRetry }: { error: ApiRequestError; onRetry?: () => void }) {
  if (error.code === "forbidden") return <PickCustomer />;
  if (error.code === "unauthenticated")
    return (
      <EmptyState
        title="Your session has ended"
        action={
          <Link href="/login" className={btn.primary}>
            Sign in
          </Link>
        }
      >
        Sign in again to keep ordering.
      </EmptyState>
    );
  return (
    <EmptyState
      title="Couldn't load this"
      action={
        onRetry ? (
          <button type="button" onClick={onRetry} className={btn.secondary}>
            Try again
          </button>
        ) : undefined
      }
    >
      <span role="alert">{error.message}</span>
    </EmptyState>
  );
}
