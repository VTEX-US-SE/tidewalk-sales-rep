import { handler, json } from "@/lib/server/api";
import { clearSession, readSession } from "@/lib/server/session";
import { logout } from "@/lib/vtex/identity";

export const POST = handler(async () => {
  const s = await readSession();
  if (s?.token) await logout(s.token);
  await clearSession();
  return json({ ok: true as const });
});
