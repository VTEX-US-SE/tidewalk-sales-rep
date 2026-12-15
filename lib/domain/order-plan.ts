import type { Address, Customer } from "../contract";

// Builds the Checkout API calls that place an order for a customer on a rep's behalf.
// Pure: no I/O, so the dry run and the unit tests show exactly what would be sent.
//
// Documented flow ("Creating a regular order from an existing cart", Checkout API, Payments Gateway API):
//  1. GET  /api/checkout/pub/orderForm?forceNewCart=true&sc=          new cart in the contract's trade policy
//  2. POST /api/checkout/pub/orderForm/{id}/items?sc=                   items
//  3. POST /api/checkout/pub/orderForm/{id}/attachments/clientProfileData   customer (corporate fields from the contract, buyer email)
//  4. POST /api/checkout/pub/orderForm/{id}/attachments/shippingData        the unit's address + SLA per item
//  5. POST /api/checkout/pub/orderForm/{id}/attachments/openTextField       "PO … · Placed by <rep> on behalf of <customer>"
//     (attachment name documented in vtex.js for Checkout `sendAttachment("openTextField", { value })`)
//  6. PUT  /api/checkout/pub/orderForm/{id}/customData/tidewalk            "Set multiple custom field values"; the `tidewalk`
//     app (poNumber, placedBy, repEmail, deliveryNotes) is declared in the account's orderForm configuration
//  7. POST /api/checkout/pub/orderForm/{id}/attachments/paymentData         Promissory (payment system 17)
//  8. POST /api/checkout/pub/orderForm/{id}/transaction                     place order
//  9. POST https://{account}.vtexpayments.com.br/api/payments/transactions/{transactionId}/payments?orderId={orderGroup}
//     Promissory carries no card data, so this runs server-side with the app key (no PCI scope).
// 10. POST /api/checkout/pub/gatewayCallback/{orderGroup}                  process (with the Vtex_CHKO_Auth cookie from step 8)
// Steps 8 to 10 must finish within 5 minutes or VTEX cancels the order as incomplete.

export const PROMISSORY_PAYMENT_SYSTEM = "17";
export const CUSTOM_APP_ID = "tidewalk";

export interface PlanRep {
  name: string;
  login: string;
  email?: string;
}

export interface PlanBuyer {
  email: string;
  firstName?: string;
  lastName?: string;
}

export interface PlanLine {
  skuId: string;
  quantity: number;
  /** SLA chosen by the simulation for this SKU (e.g. "Standard Delivery (East)"). */
  slaId?: string;
}

export interface PlanInput {
  customer: Pick<Customer, "contractId" | "corporateName" | "document" | "phone" | "tradePolicy">;
  documentType?: string;
  tradeName?: string;
  buyer: PlanBuyer;
  address: Address;
  lines: PlanLine[];
  rep: PlanRep;
  poNumber?: string;
  note?: string;
  /** Order value in cents (from the orderForm at placement; from the simulation in a dry run). */
  valueCents: number;
}

export interface PlanStep {
  name: string;
  method: "GET" | "POST" | "PUT";
  host: "checkout" | "payments";
  path: string;
  query?: Record<string, string>;
  body?: unknown;
}

/** Strips control characters and trims to `max`. */
export function cleanText(value: string | undefined | null, max: number): string {
  return (value ?? "").replace(/[\u0000-\u001f\u007f<>]/g, " ").replace(/\s+/g, " ").trim().slice(0, max);
}

/** The free-text note on the order: PO, who placed it and for whom, then the rep's note. */
export function openTextFieldValue(input: Pick<PlanInput, "poNumber" | "rep" | "customer" | "note">): string {
  const po = cleanText(input.poNumber, 50);
  const parts = [
    po ? `PO ${po}` : null,
    `Placed by ${cleanText(input.rep.name, 80)} (${cleanText(input.rep.login, 80)}) on behalf of ${cleanText(input.customer.corporateName, 120)} via Tidewalk Sales Rep`,
    cleanText(input.note, 300) || null,
  ];
  return parts.filter(Boolean).join(" · ");
}

export function clientProfileData(input: Pick<PlanInput, "customer" | "buyer" | "documentType" | "tradeName">) {
  const { customer, buyer } = input;
  return {
    email: buyer.email,
    firstName: buyer.firstName || customer.corporateName,
    lastName: buyer.lastName || "",
    documentType: customer.document ? input.documentType || "EIN" : undefined,
    document: customer.document || undefined,
    phone: customer.phone,
    isCorporate: true,
    corporateName: customer.corporateName,
    tradeName: input.tradeName || customer.corporateName,
    corporateDocument: customer.document || undefined,
    corporatePhone: customer.phone,
  };
}

export function shippingData(address: Address, receiverName: string, logistics: { itemIndex: number; slaId?: string }[]) {
  return {
    clearAddressIfPostalCodeNotFound: false,
    selectedAddresses: [
      {
        addressType: "commercial",
        receiverName,
        addressId: address.id,
        postalCode: address.postalCode,
        city: address.city,
        state: address.state,
        country: address.country || "USA",
        street: address.street,
        number: address.number ?? "",
        neighborhood: "",
        complement: address.complement ?? "",
        reference: null,
        geoCoordinates: [],
      },
    ],
    logisticsInfo: logistics.map((l) => ({
      itemIndex: l.itemIndex,
      selectedSla: l.slaId ?? null,
      selectedDeliveryChannel: "delivery",
    })),
  };
}

export function customData(input: Pick<PlanInput, "poNumber" | "rep" | "note">) {
  return {
    poNumber: cleanText(input.poNumber, 50),
    placedBy: `${cleanText(input.rep.name, 80)} (${cleanText(input.rep.login, 80)})`,
    repEmail: cleanText(input.rep.email, 120),
    deliveryNotes: cleanText(input.note, 300),
  };
}

export function paymentData(valueCents: number) {
  return {
    payments: [
      {
        paymentSystem: PROMISSORY_PAYMENT_SYSTEM,
        installments: 1,
        value: valueCents,
        referenceValue: valueCents,
      },
    ],
  };
}

export function transactionBody(orderFormId: string, valueCents: number) {
  return { referenceId: orderFormId, savePersonalData: false, optinNewsLetter: false, value: valueCents, referenceValue: valueCents, interestValue: 0 };
}

export function gatewayPayments(valueCents: number, transactionId: string, merchantName: string) {
  return [
    {
      paymentSystem: Number(PROMISSORY_PAYMENT_SYSTEM),
      installments: 1,
      currencyCode: "USD",
      value: valueCents,
      installmentsInterestRate: 0,
      installmentsValue: valueCents,
      referenceValue: valueCents,
      fields: {},
      transaction: { id: transactionId, merchantName },
    },
  ];
}

/**
 * The full call list. Ids VTEX returns during placement appear as placeholders:
 * {orderFormId}, {transactionId}, {orderGroup}, {merchantName}. Item indexes assume the
 * orderForm keeps the request order; at placement they are re-read from the orderForm.
 */
export function buildOrderPlan(input: PlanInput): PlanStep[] {
  const sc = input.customer.tradePolicy;
  const of = "/api/checkout/pub/orderForm/{orderFormId}";
  const receiver = [input.buyer.firstName, input.buyer.lastName].filter(Boolean).join(" ") || input.customer.corporateName;
  return [
    { name: "createCart", method: "GET", host: "checkout", path: "/api/checkout/pub/orderForm", query: { forceNewCart: "true", sc } },
    {
      name: "addItems",
      method: "POST",
      host: "checkout",
      path: `${of}/items`,
      query: { sc },
      body: { orderItems: input.lines.map((l) => ({ id: l.skuId, quantity: l.quantity, seller: "1" })) },
    },
    { name: "clientProfileData", method: "POST", host: "checkout", path: `${of}/attachments/clientProfileData`, body: clientProfileData(input) },
    {
      name: "shippingData",
      method: "POST",
      host: "checkout",
      path: `${of}/attachments/shippingData`,
      body: shippingData(input.address, receiver, input.lines.map((l, itemIndex) => ({ itemIndex, slaId: l.slaId }))),
    },
    { name: "openTextField", method: "POST", host: "checkout", path: `${of}/attachments/openTextField`, body: { value: openTextFieldValue(input) } },
    { name: "customData", method: "PUT", host: "checkout", path: `${of}/customData/${CUSTOM_APP_ID}`, body: customData(input) },
    { name: "paymentData", method: "POST", host: "checkout", path: `${of}/attachments/paymentData`, body: paymentData(input.valueCents) },
    { name: "placeOrder", method: "POST", host: "checkout", path: `${of}/transaction`, body: transactionBody("{orderFormId}", input.valueCents) },
    {
      name: "sendPayments",
      method: "POST",
      host: "payments",
      path: "/api/payments/transactions/{transactionId}/payments",
      query: { orderId: "{orderGroup}" },
      body: gatewayPayments(input.valueCents, "{transactionId}", "{merchantName}"),
    },
    { name: "processOrder", method: "POST", host: "checkout", path: "/api/checkout/pub/gatewayCallback/{orderGroup}" },
  ];
}
