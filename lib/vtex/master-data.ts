import "server-only";

import { vtexGet, vtexRequest, VtexHttpError, type VtexAuth } from "./http";

// Master Data v1 entities used by Buyer Portal: CL (contracts), AD (addresses),
// shopper (buyer data). Docs: B2B Contracts API, B2B Addresses API, B2B Buyer Data API.

const enc = encodeURIComponent;
const APP: VtexAuth = { kind: "appKey" };

export interface ContractDoc {
  id: string;
  corporateName?: string | null;
  tradeName?: string | null;
  corporateDocument?: string | null;
  documentType?: string | null;
  customerClass?: string | null;
  priceTables?: string | null;
  tradePolicy?: string | null;
  phone?: string | null;
  businessPhone?: string | null;
  isCorporate?: boolean | null;
  approved?: boolean | null;
}

export const CONTRACT_FIELDS = [
  "id",
  "corporateName",
  "tradeName",
  "corporateDocument",
  "documentType",
  "customerClass",
  "priceTables",
  "tradePolicy",
  "phone",
  "businessPhone",
  "isCorporate",
  "approved",
];

export interface AddressDoc {
  id: string;
  addressLabel?: string | null;
  addressType?: string | null;
  receiverName?: string | null;
  street?: string | null;
  number?: string | null;
  complement?: string | null;
  neighborhood?: string | null;
  city?: string | null;
  state?: string | null;
  postalCode?: string | null;
  country?: string | null;
  isActive?: boolean | null;
}

const ADDRESS_FIELDS = ["id", "addressLabel", "addressType", "receiverName", "street", "number", "complement", "neighborhood", "city", "state", "postalCode", "country", "isActive"];

export interface ShopperDoc {
  userId: string;
  firstName?: string | null;
  lastName?: string | null;
  email?: string | null;
}

/** Master Data `_where` values are quoted; drop characters that could break out. */
export function escapeWhere(value: string): string {
  return String(value).replace(/["\\()]/g, "");
}

async function getDoc<T>(entity: string, id: string, fields: string[], auth: VtexAuth): Promise<T | null> {
  try {
    return await vtexGet<T>(`/api/dataentities/${entity}/documents/${enc(id)}`, auth, { _fields: fields.join(",") });
  } catch (err) {
    if (err instanceof VtexHttpError && err.status === 404) return null;
    throw err;
  }
}

async function search<T>(entity: string, where: string | undefined, fields: string[], auth: VtexAuth, range = "0-99", schema?: string): Promise<T[]> {
  const res = await vtexRequest<T[]>({
    path: `/api/dataentities/${entity}/search`,
    query: { _where: where, _fields: fields.join(","), _schema: schema },
    headers: { "REST-Range": `resources=${range}` },
    auth,
  });
  return Array.isArray(res.data) ? res.data : [];
}

export function getContract(id: string, auth: VtexAuth = APP) {
  return getDoc<ContractDoc>("CL", id, CONTRACT_FIELDS, auth);
}

/** Contracts by id (batched `_where id=... OR id=...`). */
export async function getContracts(ids: string[], auth: VtexAuth = APP): Promise<ContractDoc[]> {
  if (!ids.length) return [];
  const out: ContractDoc[] = [];
  for (let i = 0; i < ids.length; i += 40) {
    const chunk = ids.slice(i, i + 40);
    const where = chunk.map((id) => `id=${escapeWhere(id)}`).join(" OR ");
    out.push(...(await search<ContractDoc>("CL", where, CONTRACT_FIELDS, auth)));
  }
  return out;
}

/** All B2B contracts (corporate CL documents), for reps with no portfolio assigned. */
export function listAllContracts(auth: VtexAuth = APP): Promise<ContractDoc[]> {
  return search<ContractDoc>("CL", "isCorporate=true", CONTRACT_FIELDS, auth, "0-999");
}

export function getAddress(id: string, auth: VtexAuth = APP) {
  return getDoc<AddressDoc>("AD", id, ADDRESS_FIELDS, auth);
}

export async function getShoppersByUserIds(userIds: string[], auth: VtexAuth = APP): Promise<ShopperDoc[]> {
  if (!userIds.length) return [];
  const where = userIds.map((id) => `userId=${escapeWhere(id)}`).join(" OR ");
  // `shopper` is a schema entity (v1): filters need `_schema=v1`, or VTEX answers "field not found".
  return search<ShopperDoc>("shopper", where, ["userId", "firstName", "lastName", "email"], auth, "0-99", "v1");
}
