// Shared contract between the server (lib/server, lib/vtex, app/api) and the UI (app/(rep), components).
// The UI only imports types from here and calls the route handlers listed below with fetch.
// Every value comes from VTEX on the server; the UI never holds keys or tokens.

export type Money = number; // USD, decimal (e.g. 12.5), converted from VTEX cents on the server

export interface Rep {
  userId: string;
  login: string; // username or email used to sign in
  name: string;
  teamUnitId: string; // Sales Team org unit
  teamName: string; // e.g. "Sales Territory - Mountain & Pacific"
  portfolio: "assigned" | "all"; // "all" when the team has no contractIds scope, or for a manager
  role?: "rep" | "manager"; // "manager": login listed in SALES_MANAGER_LOGINS, sees all customers
  demo?: boolean; // signed in with the demo passcode (no VTEX ID session)
}

export interface Address {
  id: string;
  name?: string;
  street: string;
  number?: string;
  complement?: string;
  city: string;
  state: string; // US state code
  postalCode: string; // ZIP
  country: "USA" | string;
}

export interface Customer {
  contractId: string;
  corporateName: string;
  customerClass?: string; // Supermarket, Grocery Chain, ...
  document?: string; // EIN
  email?: string; // buyer contact used on the order
  phone?: string;
  city?: string;
  state?: string;
  tradePolicy: string; // sc
  collections: string[];
  unitId?: string; // buyer org unit linked to the contract
  addresses: Address[];
  paymentLabel: string; // e.g. "Promissory / on account"
}

export interface ProductSummary {
  productId: string;
  slug: string; // linkText
  name: string;
  brand: string;
  image?: string;
  images: string[];
  priceFrom?: Money; // lowest selling price in the customer's sc
  listPriceFrom?: Money;
  colors: { name: string; hex?: string; image?: string }[];
}

export interface Sku {
  skuId: string;
  color: string;
  size: string; // US size label
  image?: string;
  available: boolean;
}

export interface ProductDetail extends ProductSummary {
  description: string; // HTML, cleaned on the server
  casePack?: string;
  skus: Sku[];
}

export type Dc = "East" | "West" | "Unknown";

export interface SimulatedLine {
  skuId: string;
  quantity: number;
  available: boolean;
  price: Money; // unit selling price
  listPrice?: Money;
  dc: Dc; // from the simulation's logistics (warehouse / dock)
  shippingEstimate?: string; // e.g. "2bd"
}

export interface Simulation {
  lines: SimulatedLine[];
  subtotal: Money;
  shipping: Money;
  total: Money;
}

export interface CartLine {
  skuId: string;
  productId: string;
  name: string;
  color: string;
  size: string;
  image?: string;
  quantity: number;
}

export interface OrderDraft {
  contractId: string;
  addressId: string;
  lines: { skuId: string; quantity: number }[];
  poNumber?: string;
  note?: string;
}

export interface PlacedOrder {
  orderId: string;
  status: string;
}

export interface OrderSummary {
  orderId: string;
  createdAt: string; // ISO
  status: string;
  statusLabel: string;
  total: Money;
  items: number;
  placedByRep?: string;
}

export type ApiError = { error: string; code: "unauthenticated" | "forbidden" | "not_found" | "setup" | "vtex" };

// Route handlers (all JSON, all under /api, all require the rep session cookie except auth):
// POST /api/auth/login         { login, password }            -> { rep: Rep } | ApiError
// POST /api/auth/logout                                        -> { ok: true }
// GET  /api/me                                                 -> { rep: Rep } | ApiError
// GET  /api/customers?q=                                       -> { customers: Customer[] }
// POST /api/acting-as          { contractId } | { contractId: null }  -> { customer: Customer | null }
// GET  /api/acting-as                                          -> { customer: Customer | null }
// GET  /api/products?q=&page=                                  -> { products: ProductSummary[], total: number }   (scoped to acting customer)
// GET  /api/products/[slug]                                    -> { product: ProductDetail }
// POST /api/simulate           { lines: {skuId, quantity}[], addressId? } -> { simulation: Simulation }
// POST /api/orders             OrderDraft & { dryRun?: boolean } -> { order: PlacedOrder } | { payload: unknown } (dryRun)
// GET  /api/orders                                             -> { orders: OrderSummary[] }   (acting customer)
// The cart lives client-side (localStorage key "tw-rep-cart:<contractId>") as CartLine[].
