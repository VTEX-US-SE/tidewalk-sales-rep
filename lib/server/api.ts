import "server-only";

import type { ApiError, Customer } from "../contract";
import { demoConfig } from "../domain/access";
import { isConfigured, missingEnv } from "../vtex/config";
import { authenticatedUser } from "../vtex/identity";
import { VtexHttpError } from "../vtex/http";
import { ForbiddenCustomerError, getAuthorizedCustomer } from "./customers";
import { loadRep, NotARepError, type RepContext } from "./rep";
import { clearSession, readSession } from "./session";
import type { SessionData } from "./session-token";

// Route handler helpers: JSON errors in the ApiError shape, setup and session checks.
// Error bodies never carry VTEX responses, tokens or keys.

export function json<T>(body: T, status = 200): Response {
  return Response.json(body, { status, headers: { "Cache-Control": "private, no-store" } });
}

export function apiError(code: ApiError["code"], error: string, status: number): Response {
  return json<ApiError>({ error, code }, status);
}

export class ApiFailure extends Error {
  constructor(
    readonly code: ApiError["code"],
    message: string,
    readonly status: number,
  ) {
    super(message);
  }
}

/** Rejects cross-site POSTs (CSRF): Origin, when present, must match the host. */
export function sameOrigin(request: Request): boolean {
  const origin = request.headers.get("origin");
  if (!origin) return true;
  try {
    return new URL(origin).host === new URL(request.url).host;
  } catch {
    return false;
  }
}

export function setupError(): Response | null {
  if (isConfigured()) return null;
  return apiError("setup", `Server setup incomplete. Missing env vars: ${missingEnv().join(", ") || "VTEX_ACCOUNT (invalid)"}`, 503);
}

export interface RepSession extends RepContext {
  session: SessionData;
  /** VTEX ID token; null in a demo session. */
  token: string | null;
}

/**
 * Signed-in rep for this request, or throws ApiFailure.
 * `revalidate` also asks VTEX ID whether the token is still valid (used by /api/me and orders).
 */
export async function requireRep(opts: { revalidate?: boolean } = {}): Promise<RepSession> {
  const s = await readSession();
  if (!s) throw new ApiFailure("unauthenticated", "Sign in to continue", 401);
  if (s.data.demo) {
    // Demo sessions end as soon as the demo env vars are removed or changed.
    const demo = demoConfig(process.env);
    if (!demo || demo.login.toLowerCase() !== s.data.login.toLowerCase()) {
      await clearSession();
      throw new ApiFailure("unauthenticated", "Demo sign-in is off. Sign in again.", 401);
    }
  } else if (opts.revalidate) {
    const user = await authenticatedUser(s.token!);
    if (!user || user.userId !== s.data.userId) {
      await clearSession();
      throw new ApiFailure("unauthenticated", "Your session expired. Sign in again.", 401);
    }
  }
  try {
    const ctx = await loadRep(s.data.userId, s.data.login, { demo: s.data.demo });
    return { ...ctx, session: s.data, token: s.token };
  } catch (err) {
    if (err instanceof NotARepError) throw new ApiFailure("forbidden", "This app is for sales reps", 403);
    throw err;
  }
}

/** The customer the rep is acting for, re-authorized against the portfolio. */
export async function requireActingCustomer(rep: RepSession): Promise<Customer> {
  const contractId = rep.session.actingContractId;
  if (!contractId) throw new ApiFailure("forbidden", "Pick a customer first", 409);
  try {
    return await getAuthorizedCustomer(rep.portfolio, contractId);
  } catch (err) {
    if (err instanceof ForbiddenCustomerError) throw new ApiFailure("forbidden", err.message, 403);
    throw err;
  }
}

/** Wraps a handler: setup check, ApiFailure → JSON, VTEX errors → 502 without details. */
export function handler<A extends unknown[]>(fn: (...args: A) => Promise<Response>) {
  return async (...args: A): Promise<Response> => {
    const setup = setupError();
    if (setup) return setup;
    const req = args[0];
    if (req instanceof Request && req.method !== "GET" && !sameOrigin(req)) return apiError("forbidden", "Cross-site request refused", 403);
    try {
      return await fn(...args);
    } catch (err) {
      if (err instanceof ApiFailure) return apiError(err.code, err.message, err.status);
      if (err instanceof VtexHttpError) {
        console.error(`[vtex] ${err.message}`);
        return apiError("vtex", "VTEX did not answer as expected. Try again.", 502);
      }
      console.error("[api] unexpected error", err instanceof Error ? err.message : "unknown");
      return apiError("vtex", "Something went wrong. Try again.", 500);
    }
  };
}

export async function readJson<T>(request: Request): Promise<T> {
  try {
    return (await request.json()) as T;
  } catch {
    throw new ApiFailure("forbidden", "Invalid JSON body", 400);
  }
}
