import { describe, expect, it } from "vitest";
import { activeAccount, holdExpiry, holdMinutesFor, providerFor, DEFAULT_MANUAL_HOLD_MINUTES } from "@/lib/payments";
import { HOLD_CHOICES, manualProvider, manualSettingsFromForm } from "@/lib/payments/manual";
import type { DepositRequest, PaymentAccount } from "@/lib/payments/types";
import { pendingDepositWindow, toPendingDeposit } from "@/lib/deposits";

const STUDIO = "5b0d1e2a-0000-4000-8000-00000000a001";
const acc = (over: Partial<PaymentAccount>): PaymentAccount => ({
  id: "acc", studio_id: STUDIO, provider: "manual", charges_enabled: true, hold_minutes: null,
  manual_instructions: [{ method: "wave", number: "+2250700000000" }], cinetpay_site_id: null,
  stripe_account_id: null, stripe_livemode: null, ...over,
});
const req: DepositRequest = {
  bookingId: "b1", reference: "AB12CD34", amountMinor: 13_500, currency: "XOF",
  guest: { name: "Kader", phone: "+2250707070707", email: "k@example.com" },
  returnUrl: "http://s.test/reserver/retour?resa=b1", label: "Acompte", locale: "fr",
};

describe("activeAccount", () => {
  it("picks the manual account when it is the only enabled one", () => {
    expect(activeAccount([acc({})], null)?.provider).toBe("manual");
  });
  it("returns null with no account", () => {
    expect(activeAccount([], null)).toBeNull();
  });
  it("never picks the CinetPay demo placeholder", () => {
    expect(activeAccount([acc({ provider: "cinetpay", cinetpay_site_id: "DEMO-PLACEHOLDER", manual_instructions: null })], null)).toBeNull();
  });
  it("skips accounts that can't take payments", () => {
    expect(activeAccount([acc({ charges_enabled: false })], null)).toBeNull();
  });
  it("only picks providers that have an adapter", () => {
    const real = acc({ id: "cp", provider: "cinetpay", cinetpay_site_id: "123456", manual_instructions: null });
    expect(activeAccount([real, acc({ id: "m" })], null)?.id).toBe("m");
  });
  it("puts an enabled card account first, only with a key of the same mode", () => {
    const card = acc({ id: "st", provider: "stripe", stripe_account_id: "acct_1", stripe_livemode: false });
    expect(activeAccount([acc({ id: "m" }), card], "test")?.id).toBe("st");
    expect(activeAccount([acc({ id: "m" }), card], "live")?.id).toBe("m"); // sandbox account in production
    expect(activeAccount([card], null)).toBeNull();
    expect(activeAccount([acc({ id: "m" }), { ...card, charges_enabled: false }], "test")?.id).toBe("m");
  });
});

describe("holdMinutesFor", () => {
  it("manual accounts default to 12 h", () => {
    expect(DEFAULT_MANUAL_HOLD_MINUTES).toBe(720);
    expect(holdMinutesFor(acc({ hold_minutes: null }), 10)).toBe(720);
  });
  it("uses the account's own hold length", () => {
    expect(holdMinutesFor(acc({ hold_minutes: 480 }), 10)).toBe(480);
  });
  it("online providers without a value use the studio's hold", () => {
    expect(holdMinutesFor(acc({ provider: "cinetpay", hold_minutes: null }), 10)).toBe(10);
  });
});

describe("holdExpiry", () => {
  const now = new Date("2027-01-16T09:00:00Z");
  const start = new Date("2027-01-16T11:00:00Z");
  it("never runs past the session start", () => {
    expect(holdExpiry(now, start, 720).toISOString()).toBe("2027-01-16T11:00:00.000Z");
  });
  it("ends after the hold length when that comes first", () => {
    expect(holdExpiry(now, start, 60).toISOString()).toBe("2027-01-16T10:00:00.000Z");
  });
});

describe("manualProvider", () => {
  it("returns payment instructions keyed by the booking reference", async () => {
    const d = await manualProvider.createDeposit(acc({}), req);
    expect(d).toEqual({ kind: "instructions", providerRef: "AB12CD34", instructions: [{ method: "wave", number: "+2250700000000" }] });
  });
  it("refuses an account without instructions", async () => {
    await expect(manualProvider.createDeposit(acc({ manual_instructions: [] }), req)).rejects.toThrow();
  });
  it("refunds are always done by hand", async () => {
    expect(await manualProvider.refund(acc({}), { id: "p", provider_ref: "AB12CD34", amount_minor: 13_500 }, 13_500, "r")).toEqual({ status: "manual_required" });
  });
});

describe("providerFor", () => {
  it("has no CinetPay adapter yet", () => {
    expect(() => providerFor("cinetpay")).toThrow("provider_not_implemented");
  });
  it("returns the manual adapter", () => {
    expect(providerFor("manual").id).toBe("manual");
  });
});

describe("toPendingDeposit", () => {
  const now = new Date("2027-01-16T09:00:00Z");
  const row = {
    id: "b1", reference: "AB12CD34", guest_name: "Kader", guest_phone: "+2250707070707", room: "Cabine A",
    during: '["2027-01-16 12:00:00+00","2027-01-16 15:00:00+00")', status: "hold",
    hold_expires_at: "2027-01-16T12:00:00Z", deposit_minor: 13_500, currency: "XOF", payment_status: "pending",
  };
  it("a running hold is not expired", () => {
    const d = toPendingDeposit(row, now);
    expect(d.expired).toBe(false);
    expect(d.start.toISOString()).toBe("2027-01-16T12:00:00.000Z");
    expect(d.holdExpiresAt?.toISOString()).toBe("2027-01-16T12:00:00.000Z");
  });
  it("a hold past its deadline counts as expired before the cron runs", () => {
    expect(toPendingDeposit({ ...row, hold_expires_at: "2027-01-16T08:59:00Z" }, now).expired).toBe(true);
  });
  it("an expired booking is expired", () => {
    expect(toPendingDeposit({ ...row, status: "expired" }, now).expired).toBe(true);
  });
});

describe("manualSettingsFromForm", () => {
  const form = (rows: [string, string, string][], hold: string) => {
    const f = new FormData();
    for (const [m, n, h] of rows) { f.append("method", m); f.append("number", n); f.append("holder", h); }
    f.set("holdMinutes", hold);
    return f;
  };
  it("keeps filled rows, drops blank ones, trims", () => {
    const r = manualSettingsFromForm(form([["wave", " +2250700000000 ", ""], ["orange_money", "", ""]], "720"));
    expect(r).toEqual({ ok: true, instructions: [{ method: "wave", number: "+2250700000000" }], holdMinutes: 720 });
  });
  it("keeps a holder name when given", () => {
    const r = manualSettingsFromForm(form([["cash", "Au studio", "A. Koné"]], "120"));
    expect(r.ok && r.instructions[0].holder).toBe("A. Koné");
  });
  it("refuses no method at all", () => {
    expect(manualSettingsFromForm(form([["wave", "", ""]], "720")).ok).toBe(false);
  });
  it("refuses a hold length outside the choices", () => {
    expect(HOLD_CHOICES).toEqual([120, 360, 720, 1440, 2880]);
    expect(manualSettingsFromForm(form([["wave", "+2250700000000", ""]], "30")).ok).toBe(false);
  });
  it("refuses an unknown method", () => {
    expect(manualSettingsFromForm(form([["paypal", "x@y.z", ""]], "720")).ok).toBe(false);
  });
});

describe("pendingDepositWindow", () => {
  it("lists holds expired within 72 h, from payments at most 120 h old (a hold lasts up to 48 h)", () => {
    const w = pendingDepositWindow(new Date("2027-01-16T12:00:00Z"));
    expect(w.holdsSince).toBe("2027-01-13T12:00:00.000Z");
    expect(w.paymentsSince).toBe("2027-01-11T12:00:00.000Z");
  });
});
