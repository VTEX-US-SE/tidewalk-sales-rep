import { ApiFailure, handler, json, readJson } from "@/lib/server/api";
import { loadRep, NotARepError } from "@/lib/server/rep";
import { writeSession } from "@/lib/server/session";
import { authenticatedUser, login } from "@/lib/vtex/identity";

// POST { login, password } → { rep }. Sets two httpOnly cookies; the VTEX token is never in the body.

const MESSAGES = {
  INVALID_CREDENTIALS: "Invalid username or password",
  BLOCKED: "This user is blocked. Contact your administrator.",
  UNAVAILABLE: "Sign-in is temporarily unavailable",
} as const;

export const POST = handler(async (request: Request) => {
  const body = await readJson<{ login?: unknown; password?: unknown }>(request);
  const user = typeof body.login === "string" ? body.login.trim() : "";
  const password = typeof body.password === "string" ? body.password : "";
  if (!user || !password || user.length > 254 || password.length > 256) {
    throw new ApiFailure("unauthenticated", MESSAGES.INVALID_CREDENTIALS, 400);
  }

  const result = await login(user, password);
  if (!result.ok) {
    throw new ApiFailure("unauthenticated", MESSAGES[result.reason], result.reason === "UNAVAILABLE" ? 503 : 401);
  }

  const who = await authenticatedUser(result.token);
  if (!who) throw new ApiFailure("unauthenticated", MESSAGES.UNAVAILABLE, 503);

  let ctx;
  try {
    ctx = await loadRep(who.userId, user);
  } catch (err) {
    if (err instanceof NotARepError) throw new ApiFailure("forbidden", "This app is for sales reps", 403);
    throw err;
  }

  const ttl = result.expiresInSeconds && result.expiresInSeconds > 60 ? Math.min(result.expiresInSeconds, 12 * 3600) : undefined;
  await writeSession(
    { userId: who.userId, login: user, teamUnitId: ctx.rep.teamUnitId, actingContractId: null },
    result.token,
    ttl,
  );
  return json({ rep: ctx.rep });
});
