import "server-only";

import { vtexGet } from "./http";

// Orders API (OMS), app key. Doc: https://developers.vtex.com/docs/api-reference/orders-api
//   GET /api/oms/pvt/orders?clientCorporateDoc=&clientEmail=&orderBy=creationDate,desc&per_page=
//   GET /api/oms/pvt/orders/{orderId}
// `q` is OMS full-text search (order id among others); combined with clientEmail or
// clientCorporateDoc it answers whether an order belongs to that customer, since the
// email on the order itself comes masked.

export interface OmsListItem {
  orderId: string;
  creationDate: string;
  status: string;
  statusDescription?: string;
  totalValue: number;
  totalItems?: number;
}

export async function listOrders(filter: { clientCorporateDoc?: string; clientEmail?: string; q?: string }, perPage = 30): Promise<OmsListItem[]> {
  // OMS stores the corporate document as digits only (an EIN "11-3398120" is "113398120").
  const clientCorporateDoc = filter.clientCorporateDoc?.replace(/\D/g, "") || undefined;
  const res = await vtexGet<{ list?: OmsListItem[] }>("/api/oms/pvt/orders", { kind: "appKey" }, {
    ...filter,
    ...(clientCorporateDoc ? { clientCorporateDoc } : {}),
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
  // Fields read by the order detail page (lib/domain/order-detail.ts). Money in cents.
  statusDescription?: string;
  creationDate?: string;
  authorizedDate?: string | null;
  invoicedDate?: string | null;
  value?: number;
  totals?: { id: string; name?: string; value: number }[];
  items?: {
    id: string;
    productId: string;
    name: string;
    quantity: number;
    price?: number;
    listPrice?: number;
    sellingPrice?: number;
    imageUrl?: string;
  }[];
  shippingData?: {
    address?: {
      receiverName?: string | null;
      street?: string | null;
      number?: string | null;
      complement?: string | null;
      city?: string | null;
      state?: string | null;
      postalCode?: string | null;
      country?: string | null;
    } | null;
    logisticsInfo?: {
      itemIndex: number;
      selectedSla?: string | null;
      shippingEstimateDate?: string | null;
      deliveryIds?: { warehouseId?: string; courierName?: string; dockId?: string }[];
    }[];
  } | null;
  packageAttachment?: { packages?: OmsPackage[] | null } | null;
}

/** An invoice and its shipment (`packageAttachment.packages[]`). */
export interface OmsPackage {
  courier?: string | null;
  invoiceNumber?: string | null;
  invoiceValue?: number | null;
  invoiceUrl?: string | null;
  issuanceDate?: string | null;
  trackingNumber?: string | null;
  trackingUrl?: string | null;
  invoiceKey?: string | null;
  type?: string | null;
  items?: { itemIndex: number; quantity: number }[] | null;
  courierStatus?: { status?: string | null; finished?: boolean | null; deliveredDate?: string | null } | null;
}

export function getOrder(orderId: string): Promise<OmsOrder> {
  return vtexGet<OmsOrder>(`/api/oms/pvt/orders/${encodeURIComponent(orderId)}`, { kind: "appKey" });
}
