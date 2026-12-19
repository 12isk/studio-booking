import type { Json } from "@/lib/database.types";
import type { Currency } from "@/lib/money";
import type { ManualInstruction } from "@/lib/payments/manual";

export type ProviderId = "stripe" | "cinetpay" | "manual";

export type PaymentAccount = {
  id: string;
  studio_id: string;
  provider: ProviderId;
  charges_enabled: boolean;
  hold_minutes: number | null;
  manual_instructions: Json | null;
  cinetpay_site_id: string | null;
  stripe_account_id: string | null;
  stripe_livemode: boolean | null;
};

export type DepositRequest = {
  bookingId: string;
  reference: string;
  amountMinor: number;
  currency: Currency;
  guest: { name: string; phone: string; email: string };
  /** Where an online checkout sends the guest back, paid or not. */
  returnUrl: string;
  /** What the checkout page shows as the thing being paid. */
  label: string;
  locale: "fr" | "en";
};

/** Online providers send the guest to a checkout page; the manual provider tells them where to pay. */
export type DepositStart =
  | { kind: "redirect"; redirectUrl: string; providerRef: string }
  | { kind: "instructions"; instructions: ManualInstruction[]; providerRef: string };

export type RefundResult =
  | { status: "succeeded" | "processing"; providerRefundId: string }
  | { status: "manual_required" };

/** Webhook and connect methods (parseWebhook, fetchStatus, cancelPending, startConnect, refreshAccount)
 *  join this interface with the first online adapter. */
export interface PaymentProvider {
  id: ProviderId;
  createDeposit(account: PaymentAccount, req: DepositRequest): Promise<DepositStart>;
  refund(
    account: PaymentAccount,
    payment: { id: string; provider_ref: string; amount_minor: number },
    amountMinor: number,
    refundId: string,
  ): Promise<RefundResult>;
}
