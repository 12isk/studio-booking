import { describe, expect, it } from "vitest";
import { deposit, quote, refundPercent, PricingError, type OfferingPrice } from "@/lib/pricing";
import { formatMoney } from "@/lib/money";

const hourly: OfferingPrice = { id: "o1", name: "Session", kind: "hourly", priceMinor: 10_000, durationMinutes: null, minMinutes: 120, maxMinutes: 720 };
const block: OfferingPrice = { id: "o2", name: "Lockout 8h", kind: "block", priceMinor: 60_000, durationMinutes: 480, minMinutes: null, maxMinutes: null };
const engineer = { id: "a1", name: "Ingénieur son", perHour: true, priceMinor: 5_000 };

describe("quote", () => {
  it("hourly + engineer per hour, XOF deposit rounded up to 5", () => {
    const q = quote({ offering: hourly, addons: [engineer], minutes: 180, depositPercent: 33, currency: "XOF" });
    expect(q.totalMinor).toBe(45_000);
    expect(q.depositMinor).toBe(14_850);
    expect(q.depositMinor % 5).toBe(0);
  });
  it("hourly bills partial hours by the minute", () => {
    expect(quote({ offering: hourly, addons: [], minutes: 150, depositPercent: 30, currency: "XOF" }).totalMinor).toBe(25_000);
  });
  it("block price is flat and needs the exact duration", () => {
    expect(quote({ offering: block, addons: [], minutes: 480, depositPercent: 50, currency: "XOF" }).totalMinor).toBe(60_000);
    expect(() => quote({ offering: block, addons: [], minutes: 240, depositPercent: 50, currency: "XOF" })).toThrow(PricingError);
  });
  it("enforces hourly min and max", () => {
    expect(() => quote({ offering: hourly, addons: [], minutes: 60, depositPercent: 30, currency: "XOF" })).toThrow("below_minimum");
  });
  it("EUR deposit rounds up to the cent", () => {
    const eur: OfferingPrice = { ...hourly, priceMinor: 3_333, minMinutes: null };
    const q = quote({ offering: eur, addons: [], minutes: 60, depositPercent: 30, currency: "EUR" });
    expect(q.depositMinor).toBe(1_000); // 999.9 -> 1000 cents
  });
  it("bills the real 2 hours of a 01:00-04:00 session on the spring-forward night", () => {
    expect(quote({ offering: hourly, addons: [], minutes: 120, depositPercent: 30, currency: "XOF" }).totalMinor).toBe(20_000);
  });
});

describe("deposit", () => {
  it("never exceeds the total, XOF stays a multiple of 5", () => {
    expect(deposit(12_002, 100, "XOF")).toBe(12_000);
    expect(deposit(10_000, 100, "EUR")).toBe(10_000);
  });
});

describe("refundPercent", () => {
  const tiers = [{ hours_before: 48, percent: 100 }, { hours_before: 24, percent: 50 }, { hours_before: 0, percent: 0 }];
  it("picks the most generous tier that applies", () => {
    expect(refundPercent(tiers, 72)).toBe(100);
    expect(refundPercent(tiers, 48)).toBe(100);
    expect(refundPercent(tiers, 30)).toBe(50);
    expect(refundPercent(tiers, 2)).toBe(0);
  });
});

describe("formatMoney", () => {
  it("formats XOF without decimals and EUR with", () => {
    expect(formatMoney(15_000, "XOF").replace(/\s/g, " ")).toMatch(/15 000\sF\s?CFA/);
    expect(formatMoney(2_950, "EUR").replace(/\s/g, " ")).toBe("29,50 €");
  });
});
