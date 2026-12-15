import "server-only";

// Server-side configuration. Values come from process.env only and never reach the browser.

export interface VtexConfig {
  account: string;
  environment: string;
  locale: string;
  country: string;
  currency: string;
}

const REQUIRED = ["VTEX_ACCOUNT", "VTEX_APP_KEY", "VTEX_APP_TOKEN", "SESSION_SECRET"] as const;

/** Names of the required env vars that are missing (never their values). */
export function missingEnv(): string[] {
  return REQUIRED.filter((k) => !process.env[k]?.trim());
}

export function isConfigured(): boolean {
  return missingEnv().length === 0 && /^[a-z0-9-]+$/i.test(process.env.VTEX_ACCOUNT!.trim());
}

export function vtexConfig(): VtexConfig {
  const account = process.env.VTEX_ACCOUNT?.trim();
  if (!account || !/^[a-z0-9-]+$/i.test(account)) throw new Error("VTEX_ACCOUNT is missing or invalid");
  return {
    account,
    environment: process.env.VTEX_ENVIRONMENT?.trim() || "vtexcommercestable",
    locale: "en-US",
    country: "USA",
    currency: "USD",
  };
}

/** Real orders are only sent to VTEX when this is "true". Otherwise the order route answers with a dry run. */
export function orderPlacementEnabled(): boolean {
  return process.env.ORDER_PLACEMENT_ENABLED?.trim() === "true";
}

export function appKeyHeaders(): Record<string, string> {
  const appKey = process.env.VTEX_APP_KEY?.trim();
  const appToken = process.env.VTEX_APP_TOKEN?.trim();
  if (!appKey || !appToken) throw new Error("VTEX_APP_KEY and VTEX_APP_TOKEN must be set");
  return { "X-VTEX-API-AppKey": appKey, "X-VTEX-API-AppToken": appToken };
}
