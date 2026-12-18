import { manualProvider } from "@/lib/payments/manual";
import type { PaymentAccount, PaymentProvider, ProviderId } from "@/lib/payments/types";

export const DEFAULT_MANUAL_HOLD_MINUTES = 720;

const ADAPTERS: Partial<Record<ProviderId, PaymentProvider>> = { manual: manualProvider };
const ORDER: ProviderId[] = ["stripe", "cinetpay", "manual"];

/** The account a new deposit goes to: the first enabled one with an adapter, never the demo placeholder. */
export function activeAccount(accounts: PaymentAccount[]): PaymentAccount | null {
  for (const provider of ORDER) {
    if (!ADAPTERS[provider]) continue;
    const found = accounts.find(
      (a) => a.provider === provider && a.charges_enabled && a.cinetpay_site_id !== "DEMO-PLACEHOLDER",
    );
    if (found) return found;
  }
  return null;
}

export function providerFor(id: ProviderId): PaymentProvider {
  const adapter = ADAPTERS[id];
  if (!adapter) throw new Error("provider_not_implemented");
  return adapter;
}

/** Online checkouts keep the studio's short hold; manual deposits need hours for staff to see the transfer. */
export function holdMinutesFor(account: PaymentAccount, studioHoldMinutes: number): number {
  if (account.hold_minutes != null) return account.hold_minutes;
  return account.provider === "manual" ? DEFAULT_MANUAL_HOLD_MINUTES : studioHoldMinutes;
}

/** A hold never outlives the start of the session it holds. */
export function holdExpiry(now: Date, sessionStart: Date, minutes: number): Date {
  return new Date(Math.min(now.getTime() + minutes * 60_000, sessionStart.getTime()));
}
