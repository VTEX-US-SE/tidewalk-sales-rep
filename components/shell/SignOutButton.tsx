"use client";

import { useRouter } from "next/navigation";
import { useState } from "react";

import { apiFetch } from "./client-api";

export function SignOutButton() {
  const router = useRouter();
  const [pending, setPending] = useState(false);

  async function signOut() {
    setPending(true);
    // Leave even if the call fails: the session cookie is the server's to clear, the login page re-checks.
    await apiFetch<{ ok: true }>("/api/auth/logout", { method: "POST" });
    router.replace("/login");
    router.refresh();
  }

  return (
    <button
      type="button"
      onClick={signOut}
      disabled={pending}
      className="inline-flex min-h-11 items-center rounded-lg border border-[#ccc] bg-white px-3 text-sm font-medium text-ink transition-colors hover:border-brand hover:text-brand disabled:opacity-50"
    >
      {pending ? "Signing out…" : "Sign out"}
    </button>
  );
}
