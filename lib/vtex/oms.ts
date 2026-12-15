import "server-only";

import { vtexGet } from "./http";

// Orders API (OMS), app key. Doc: https://developers.vtex.com/docs/api-reference/orders-api
//   GET /api/oms/pvt/orders?clientCorporateDoc=&clientEmail=&orderBy=creationDate,desc&per_page=
//   GET /api/oms/pvt/orders/{orderId}

export interface OmsListItem {
  orderId: string;
  creationDate: string;
  status: string;
  statusDescription?: string;
  totalValue: number;
  totalItems?: number;
}

export async function listOrders(filter: { clientCorporateDoc?: string; clientEmail?: string }, perPage = 30): Promise<OmsListItem[]> {
  const res = await vtexGet<{ list?: OmsListItem[] }>("/api/oms/pvt/orders", { kind: "appKey" }, {
    ...filter,
    orderBy: "creationDate,desc",
    per_page: perPage,
    page: 1,
  });
  return res?.list ?? [];
}

export interface OmsOrder {
  orderId: string;
  status: string;
  clientProfileData?: { corporateDocument?: string | null; email?: string | null };
  customData?: { customApps?: { id: string; fields: Record<string, string> }[] } | null;
  openTextField?: { value?: string } | string | null;
}

export function getOrder(orderId: string): Promise<OmsOrder> {
  return vtexGet<OmsOrder>(`/api/oms/pvt/orders/${encodeURIComponent(orderId)}`, { kind: "appKey" });
}
