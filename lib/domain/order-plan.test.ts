import { describe, expect, it } from "vitest";
import { buildOrderPlan, openTextFieldValue, type PlanInput } from "./order-plan";

const input: PlanInput = {
  customer: { contractId: "c-1", corporateName: "Example Grocers Inc.", document: "00-0000000", phone: "+15555550100", tradePolicy: "3" },
  documentType: "EIN",
  tradeName: "Example Grocers",
  buyer: { email: "buyer@example.com", firstName: "Pat", lastName: "Buyer" },
  address: { id: "addr-1", name: "Store 1", street: "1 Main St", city: "Springfield", state: "CO", postalCode: "80203", country: "USA" },
  lines: [
    { skuId: "1018", quantity: 12, slaId: "Standard Delivery (West)" },
    { skuId: "1019", quantity: 24, slaId: "Standard Delivery (West)" },
  ],
  rep: { name: "Rep Example", login: "rep.example", email: "rep@example.com" },
  poNumber: "PO-1",
  note: "Dock 3",
  valueCents: 163000,
};

const step = (name: string) => buildOrderPlan(input).find((s) => s.name === name)!;

describe("buildOrderPlan", () => {
  it("runs the documented steps in order", () => {
    expect(buildOrderPlan(input).map((s) => s.name)).toEqual([
      "createCart", "addItems", "clientProfileData", "shippingData", "openTextField", "customData", "paymentData", "placeOrder", "sendPayments", "processOrder",
    ]);
  });
  it("uses the contract's trade policy as sc", () => {
    expect(step("createCart").query).toEqual({ forceNewCart: "true", sc: "3" });
    expect(step("addItems").query).toEqual({ sc: "3" });
    expect(step("addItems").body).toEqual({ orderItems: [{ id: "1018", quantity: 12, seller: "1" }, { id: "1019", quantity: 24, seller: "1" }] });
  });
  it("sends the customer as a corporate profile with the buyer email", () => {
    expect(step("clientProfileData").body).toMatchObject({
      email: "buyer@example.com", firstName: "Pat", lastName: "Buyer", isCorporate: true,
      corporateName: "Example Grocers Inc.", tradeName: "Example Grocers", corporateDocument: "00-0000000", documentType: "EIN",
    });
  });
  it("ships to the unit address with the simulated SLA per item", () => {
    const body = step("shippingData").body as { selectedAddresses: { addressId: string; postalCode: string }[]; logisticsInfo: unknown[] };
    expect(body.selectedAddresses[0]).toMatchObject({ addressId: "addr-1", postalCode: "80203", state: "CO", country: "USA" });
    expect(body.logisticsInfo).toEqual([
      { itemIndex: 0, selectedSla: "Standard Delivery (West)", selectedDeliveryChannel: "delivery" },
      { itemIndex: 1, selectedSla: "Standard Delivery (West)", selectedDeliveryChannel: "delivery" },
    ]);
  });
  it("pays with Promissory (payment system 17) for the order value", () => {
    expect(step("paymentData").body).toEqual({ payments: [{ paymentSystem: "17", installments: 1, value: 163000, referenceValue: 163000 }] });
    expect(step("placeOrder").body).toMatchObject({ value: 163000, referenceValue: 163000, interestValue: 0 });
    expect((step("sendPayments").body as { paymentSystem: number }[])[0].paymentSystem).toBe(17);
  });
  it("records the PO and the rep in openTextField and the tidewalk custom data", () => {
    expect(step("openTextField").body).toEqual({
      value: "PO PO-1 · Placed by Rep Example (rep.example) on behalf of Example Grocers Inc. via Tidewalk Sales Rep · Dock 3",
    });
    expect(step("customData").path).toBe("/api/checkout/pub/orderForm/{orderFormId}/customData/tidewalk");
    expect(step("customData").body).toEqual({ poNumber: "PO-1", placedBy: "Rep Example (rep.example)", repEmail: "rep@example.com", deliveryNotes: "Dock 3" });
  });
  it("cleans markup and control characters from free text", () => {
    expect(openTextFieldValue({ ...input, poNumber: "<b>PO\n2</b>", note: "" })).toBe(
      "PO b PO 2 /b · Placed by Rep Example (rep.example) on behalf of Example Grocers Inc. via Tidewalk Sales Rep",
    );
  });
});
