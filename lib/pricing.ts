import { type Currency, roundDownTo5, roundUpTo5 } from "@/lib/money";

export type PricingKind = "hourly" | "block" | "service";

export type OfferingPrice = {
  id: string;
  name: string;
  kind: PricingKind;
  priceMinor: number;              // hourly: per hour; block/service: flat
  durationMinutes: number | null;  // block/service
  minMinutes: number | null;       // hourly
  maxMinutes: number | null;       // hourly
};

export type AddonPrice = { id: string; name: string; perHour: boolean; priceMinor: number };

export type PriceLine = { label: string; amountMinor: number; kind: "offering" | "addon" };

export type Quote = {
  currency: Currency;
  minutes: number;
  lines: PriceLine[];
  totalMinor: number;
  depositPercent: number;
  depositMinor: number;
};

export class PricingError extends Error {}

export const MIN_DEPOSIT_MINOR: Record<Currency, number> = { EUR: 50, XOF: 100 };

const perMinutes = (hourly: number, minutes: number) => Math.round((hourly * minutes) / 60);

/** minutes = real elapsed minutes of the session (from UTC instants), so DST nights bill correctly. */
export function quote(input: {
  offering: OfferingPrice;
  addons: AddonPrice[];
  minutes: number;
  depositPercent: number;
  currency: Currency;
}): Quote {
  const { offering, addons, minutes, depositPercent, currency } = input;
  if (!Number.isInteger(minutes) || minutes <= 0) throw new PricingError("invalid_duration");
  if (depositPercent < 10 || depositPercent > 100) throw new PricingError("invalid_deposit_percent");

  const lines: PriceLine[] = [];
  if (offering.kind === "hourly") {
    if (offering.minMinutes && minutes < offering.minMinutes) throw new PricingError("below_minimum");
    if (offering.maxMinutes && minutes > offering.maxMinutes) throw new PricingError("above_maximum");
    lines.push({ label: offering.name, amountMinor: perMinutes(offering.priceMinor, minutes), kind: "offering" });
  } else {
    if (offering.durationMinutes !== minutes) throw new PricingError("duration_mismatch");
    lines.push({ label: offering.name, amountMinor: offering.priceMinor, kind: "offering" });
  }
  for (const a of addons) {
    lines.push({
      label: a.name,
      amountMinor: a.perHour ? perMinutes(a.priceMinor, minutes) : a.priceMinor,
      kind: "addon",
    });
  }

  const totalMinor = lines.reduce((s, l) => s + l.amountMinor, 0);
  const depositMinor = deposit(totalMinor, depositPercent, currency);
  // Providers refuse tiny charges (Stripe EUR: 0.50; CinetPay XOF: 100).
  if (depositMinor < MIN_DEPOSIT_MINOR[currency]) throw new PricingError("deposit_below_minimum");
  return { currency, minutes, lines, totalMinor, depositPercent, depositMinor };
}

/** Deposit rounds up (never under-collects), capped at the total.
 *  XOF: multiple of 5 for CinetPay, so the cap is the total rounded down to 5. */
export function deposit(totalMinor: number, percent: number, currency: Currency): number {
  const raw = Math.ceil((totalMinor * percent) / 100);
  if (currency === "XOF") return Math.min(roundUpTo5(raw), roundDownTo5(totalMinor));
  return Math.min(raw, totalMinor);
}

export type RefundTier = { hours_before: number; percent: number };

/** Percent of the deposit refunded when the guest cancels `hoursBefore` hours ahead.
 *  Tiers are matched from the most generous; no matching tier = no refund. */
export function refundPercent(tiers: RefundTier[], hoursBefore: number): number {
  const sorted = [...tiers].sort((a, b) => b.hours_before - a.hours_before);
  return sorted.find((t) => hoursBefore >= t.hours_before)?.percent ?? 0;
}
