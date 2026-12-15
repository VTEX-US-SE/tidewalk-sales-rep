import "server-only";

import { vtexGet, VtexHttpError, type VtexAuth } from "./http";

// Organization Units API (Buyer Portal). Doc:
// https://developers.vtex.com/docs/api-reference/organization-units-api
// Every call here runs with the app key, server-side.

const enc = encodeURIComponent;
const APP: VtexAuth = { kind: "appKey" };

export interface OrgUnit {
  id: string;
  name: string;
  type: string;
  path?: { ids?: string; names?: string };
}

export interface UnitScopes {
  organizationUnitId: string;
  scopes: { scope: string; ids: string[] }[];
}

/** The unit a user belongs to, or null when the user has none (404). */
export async function getUserUnit(userId: string, auth: VtexAuth = APP): Promise<OrgUnit | null> {
  try {
    return await vtexGet<OrgUnit>(`/api/organization-units/v1/${enc(userId)}/unit`, auth);
  } catch (err) {
    if (err instanceof VtexHttpError && err.status === 404) return null;
    throw err;
  }
}

export function getUnitScopes(unitId: string, auth: VtexAuth = APP): Promise<UnitScopes> {
  return vtexGet<UnitScopes>(`/api/organization-units/v1/${enc(unitId)}/scopes`, auth);
}

/** Ids in one scope of a unit (e.g. "contractIds", "addresses"). */
export function scopeIds(scopes: UnitScopes | null | undefined, scope: string): string[] {
  return scopes?.scopes?.find((s) => s.scope === scope)?.ids ?? [];
}

/** Units whose scope holds a value, e.g. every unit attached to a contract. */
export async function getUnitsByScopeValue(scope: string, value: string, auth: VtexAuth = APP): Promise<OrgUnit[]> {
  const res = await vtexGet<OrgUnit[]>(`/api/organization-units/v1/scope/${enc(scope)}/value/${enc(value)}`, auth);
  return Array.isArray(res) ? res : [];
}

export async function getUnitUsers(unitId: string, auth: VtexAuth = APP): Promise<{ userId: string; login: string }[]> {
  const res = await vtexGet<{ users?: { userId: string; login: string }[] }>(`/api/vtexid/organization-units/${enc(unitId)}/users`, auth);
  return res?.users ?? [];
}

export function getUnit(unitId: string, auth: VtexAuth = APP): Promise<OrgUnit> {
  return vtexGet<OrgUnit>(`/api/organization-units/v1/${enc(unitId)}`, auth);
}

/** Units of one type, e.g. "Sales Team" (first 100). */
export async function listUnitsByType(type: string, auth: VtexAuth = APP): Promise<OrgUnit[]> {
  const res = await vtexGet<OrgUnit[]>("/api/organization-units/v1", auth, { type, page: 1, pageSize: 100 });
  return Array.isArray(res) ? res : [];
}
