"use client";

import { useRouter, useSearchParams } from "next/navigation";
import { useState, type FormEvent } from "react";

import { btn } from "@/components/kit/ui";
import type { Rep } from "@/lib/contract";

import { apiFetch } from "./client-api";

type Problem = { kind: "error" | "forbidden" | "setup"; message: string } | null;

const input =
  "block min-h-11 w-full rounded-lg border border-line-strong bg-white px-3 text-base text-ink placeholder:text-subtle focus:border-brand focus:outline-none focus:ring-2 focus:ring-brand/20 sm:text-sm";

export function LoginForm() {
  const router = useRouter();
  const next = useSearchParams().get("next");
  // Only same-origin paths; never back to /login.
  const target = next && next.startsWith("/") && !next.startsWith("//") && !next.startsWith("/login") ? next : "/customers";
  const [login, setLogin] = useState("");
  const [password, setPassword] = useState("");
  const [pending, setPending] = useState(false);
  const [problem, setProblem] = useState<Problem>(null);

  async function onSubmit(e: FormEvent<HTMLFormElement>) {
    e.preventDefault();
    setPending(true);
    setProblem(null);
    const r = await apiFetch<{ rep: Rep }>("/api/auth/login", {
      method: "POST",
      body: JSON.stringify({ login: login.trim(), password }),
    });
    if (r.ok) {
      router.replace(target);
      router.refresh();
      return;
    }
    setPending(false);
    if (r.code === "forbidden") setProblem({ kind: "forbidden", message: "This app is for Tidewalk sales reps." });
    else if (r.code === "setup") setProblem({ kind: "setup", message: r.message });
    else if (r.code === "unauthenticated" || r.status === 401)
      setProblem({ kind: "error", message: "That username or password isn't right. Try again." });
    else if (r.status === 404 || r.status === 0) setProblem({ kind: "error", message: "Sign-in isn't available right now. Try again in a moment." });
    else setProblem({ kind: "error", message: r.message });
  }

  return (
    <form onSubmit={onSubmit} noValidate className="flex flex-col gap-4">
      {problem && (
        <div
          role="alert"
          className={`rounded-lg border px-3 py-2.5 text-sm ${
            problem.kind === "setup" ? "border-warning/30 bg-warning-bg text-warning" : "border-danger/30 bg-danger-bg text-danger"
          }`}
        >
          {problem.kind === "setup" ? (
            <>
              <p className="font-semibold">This demo isn&apos;t set up yet.</p>
              <p className="mt-1">The server is missing its VTEX account settings. {problem.message}</p>
            </>
          ) : problem.kind === "forbidden" ? (
            <>
              <p className="font-semibold">{problem.message}</p>
              <p className="mt-1">Your account isn&apos;t in a Tidewalk sales team. Buyers can order on the Tidewalk wholesale store.</p>
            </>
          ) : (
            <p>{problem.message}</p>
          )}
        </div>
      )}
      <div>
        <label htmlFor="login" className="mb-1.5 block text-sm font-medium text-ink">
          Username or email
        </label>
        <input
          id="login"
          name="login"
          autoComplete="username"
          autoCapitalize="none"
          spellCheck={false}
          required
          value={login}
          onChange={(e) => setLogin(e.target.value)}
          aria-invalid={problem?.kind === "error" || undefined}
          className={input}
        />
      </div>
      <div>
        <label htmlFor="password" className="mb-1.5 block text-sm font-medium text-ink">
          Password
        </label>
        <input
          id="password"
          name="password"
          type="password"
          autoComplete="current-password"
          required
          value={password}
          onChange={(e) => setPassword(e.target.value)}
          aria-invalid={problem?.kind === "error" || undefined}
          className={input}
        />
      </div>
      <button type="submit" disabled={pending || !login.trim() || !password} className={`${btn.primary} mt-2 min-h-11 w-full`}>
        {pending ? "Signing in…" : "Sign in"}
      </button>
    </form>
  );
}
