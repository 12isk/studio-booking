export type Currency = "EUR" | "XOF";

// XOF has no minor unit; EUR is stored in cents.
export const MINOR_PER_UNIT: Record<Currency, number> = { EUR: 100, XOF: 1 };

export function formatMoney(amountMinor: number, currency: Currency, locale: "fr" | "en" = "fr"): string {
  return new Intl.NumberFormat(locale === "fr" ? "fr-FR" : "en-GB", {
    style: "currency",
    currency,
    minimumFractionDigits: currency === "XOF" ? 0 : 2,
  }).format(amountMinor / MINOR_PER_UNIT[currency]);
}

/** CinetPay needs XOF amounts in multiples of 5. */
export const roundUpTo5 = (n: number) => Math.ceil(n / 5) * 5;
export const roundDownTo5 = (n: number) => Math.floor(n / 5) * 5;

/** Short label for form fields ("Prix total (F CFA)"). */
export const currencyLabel = (c: Currency) => (c === "XOF" ? "F CFA" : "€");
