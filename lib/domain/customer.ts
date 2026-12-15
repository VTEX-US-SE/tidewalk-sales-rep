import type { Address, Customer } from "../contract";

// Maps Buyer Portal data (contract in CL, units, AD addresses, buyer from `shopper`) to the
// app's Customer. Pure, so the order payload builder and tests share it.

export interface ContractInput {
  id: string;
  corporateName?: string | null;
  tradeName?: string | null;
  corporateDocument?: string | null;
  customerClass?: string | null;
  tradePolicy?: string | null;
  phone?: string | null;
  businessPhone?: string | null;
}

export interface AddressInput {
  id: string;
  addressLabel?: string | null;
  street?: string | null;
  number?: string | null;
  complement?: string | null;
  city?: string | null;
  state?: string | null;
  postalCode?: string | null;
  country?: string | null;
  isActive?: boolean | null;
}

export const PAYMENT_LABEL = "Promissory / on account";

/** US phone in E.164 (+1XXXXXXXXXX) when it has 10 digits (or 11 starting with 1); otherwise undefined. */
export function usPhone(raw: string | null | undefined): string | undefined {
  const digits = (raw ?? "").replace(/\D/g, "");
  if (digits.length === 10) return `+1${digits}`;
  if (digits.length === 11 && digits.startsWith("1")) return `+${digits}`;
  return undefined;
}

export function mapAddress(a: AddressInput): Address | null {
  if (a.isActive === false) return null;
  if (!a.street || !a.city || !a.state || !a.postalCode) return null;
  return {
    id: a.id,
    name: a.addressLabel ?? undefined,
    street: a.street,
    number: a.number || undefined,
    complement: a.complement || undefined,
    city: a.city,
    state: a.state,
    postalCode: a.postalCode,
    country: a.country || "USA",
  };
}

export function mapCustomer(
  contract: ContractInput,
  opts: { addresses?: AddressInput[]; unitId?: string; buyerEmail?: string } = {},
): Customer {
  const addresses = (opts.addresses ?? []).map(mapAddress).filter((a): a is Address => a !== null);
  return {
    contractId: contract.id,
    corporateName: contract.corporateName || contract.tradeName || contract.id,
    customerClass: contract.customerClass ?? undefined,
    document: contract.corporateDocument ?? undefined,
    email: opts.buyerEmail,
    phone: usPhone(contract.businessPhone || contract.phone),
    city: addresses[0]?.city,
    state: addresses[0]?.state,
    tradePolicy: contract.tradePolicy || "1",
    // CL contracts on the account carry no collections field: search is scoped by trade policy only.
    collections: [],
    unitId: opts.unitId,
    addresses,
    paymentLabel: PAYMENT_LABEL,
  };
}
