import { timingSafeEqual, createHash } from "node:crypto";

// Env-gated access features. Pure, unit-tested.
//  - SALES_MANAGER_LOGINS: comma list of logins that see every customer (portfolio "all").
//  - DEMO_REP_LOGIN + DEMO_PASSCODE: demo sign-in without VTEX ID. Both must be set.

export function parseLoginList(raw: string | undefined | null): string[] {
  return [...new Set((raw ?? "").split(",").map((s) => s.trim().toLowerCase()).filter(Boolean))];
}

export function isManagerLogin(login: string, managers: string[]): boolean {
  return managers.includes(login.trim().toLowerCase());
}

/** Constant-time string compare (hashes first so lengths don't leak). */
export function safeEqual(a: string, b: string): boolean {
  const ha = createHash("sha256").update(a, "utf8").digest();
  const hb = createHash("sha256").update(b, "utf8").digest();
  return timingSafeEqual(ha, hb);
}

export interface DemoConfig {
  login: string;
  passcode: string;
}

/** The demo sign-in config, or null unless BOTH values are set (non-empty). */
export function demoConfig(env: Record<string, string | undefined>): DemoConfig | null {
  const login = env.DEMO_REP_LOGIN?.trim();
  const passcode = env.DEMO_PASSCODE?.trim();
  return login && passcode ? { login, passcode } : null;
}

/** True when the credentials are the demo ones. Login compare is case-insensitive; passcode is exact. */
export function isDemoLogin(cfg: DemoConfig | null, login: string, password: string): boolean {
  if (!cfg) return false;
  const loginOk = safeEqual(login.trim().toLowerCase(), cfg.login.toLowerCase());
  const passOk = safeEqual(password, cfg.passcode);
  return loginOk && passOk;
}
