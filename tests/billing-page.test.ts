import { renderToStaticMarkup } from "react-dom/server";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { fr } from "@/lib/i18n/fr";

const DAY = 86_400_000;
const days = (n: number) => new Date(Date.now() + n * DAY);
const free = { priceMinor: null as number | null, due: null as Date | null, card: false, autoSuspended: false, customer: null };
let asAdmin: boolean, role: string, status: string, currency: string, billing: typeof free;
const readBilling = vi.fn(async () => billing);
const readPayments = vi.fn(async () => [] as object[]);
vi.mock("@/lib/dashboard", () => ({ getStudioContext: async () => ({ role, asAdmin, studio: { id: "s1", slug: "elan", name: "Élan", status, currency, timezone: "Africa/Abidjan" } }) }));
vi.mock("@/lib/supabase/server", () => ({ createSessionClient: async () => ({}) }));
vi.mock("@/lib/billing", () => ({ readBilling, readPayments }));
vi.mock("@/app/d/[slug]/abonnement/actions", () => ({ payByCard: vi.fn(), manageCard: vi.fn() }));
const { BillingNotice } = await import("@/app/d/[slug]/abonnement/notice");
const { Subscription } = await import("@/app/d/[slug]/abonnement/subscription");
const text = (html: string) => html.replace(/&#x27;/g, "'");
const notice = async () => text(renderToStaticMarkup(await BillingNotice({ slug: "elan" })));
const page = async () => text(renderToStaticMarkup(await Subscription({ slug: "elan" })));

beforeEach(() => {
  asAdmin = false; role = "owner"; status = "live"; currency = "XOF"; billing = { ...free, priceMinor: 15000, due: days(20) };
  readBilling.mockClear(); readPayments.mockClear();
  vi.spyOn(console, "error").mockImplementation(() => {});
});
afterEach(() => vi.unstubAllEnvs());

describe("the notice", () => {
  it.each([["paid", 20], ["due in 3 days", 3]])("says nothing when %s", async (_, n) => { billing.due = days(n); expect(await notice()).toBe(""); });
  it("late: says when booking will close, and links to the page", async () => {
    billing.due = days(-2);
    const date = new Intl.DateTimeFormat("fr-FR", { timeZone: "Africa/Abidjan", day: "numeric", month: "long", year: "numeric" }).format(days(12));
    expect(await notice()).toContain(`fermera à partir du ${date}`);
    expect(await notice()).toContain('href="/d/elan/abonnement"');
  });
  it("closed for non-payment", async () => {
    status = "suspended"; billing = { ...billing, due: days(-20), autoSuspended: true };
    expect(await notice()).toContain(fr.billing.noticeClosed);
  });
  it("paid but can't reopen: says what to check, not that it is unpaid", async () => {
    status = "suspended"; billing = { ...billing, due: days(20), autoSuspended: true };
    expect(await notice()).toContain(fr.billing.noticeBlocked);
    expect(await notice()).not.toContain("impayé");
    expect(await page()).toContain(fr.billing.next);
    expect(await page()).not.toContain("À régler depuis");
  });
  it("suspended by the admin: never blames the subscription", async () => {
    status = "suspended"; billing.due = days(-2);
    expect(await notice()).toContain(fr.closed.dashboard);
    expect(await notice()).not.toContain("impayé");
  });
  it("staff never see billing", async () => {
    role = "staff"; billing.due = days(-2);
    expect(await notice()).toBe("");
    status = "suspended";
    expect(await notice()).toContain(fr.closed.dashboard);
    expect(readBilling).not.toHaveBeenCalled();
  });
  it("a read error doesn't take the dashboard down", async () => {
    readBilling.mockRejectedValueOnce(new Error("down"));
    expect(await notice()).toBe("");
  });
});

describe("the page", () => {
  it("staff see no amount", async () => {
    role = "staff";
    expect(await page()).toContain(fr.billing.ownerOnly);
    expect(readBilling).not.toHaveBeenCalled();
  });
  it("free: nothing to pay, no payment instructions", async () => {
    billing = free; vi.stubEnv("PLATFORM_PAYMENT_NOTE", "Wave 07 00");
    expect(await page()).toContain(fr.billing.freeHint);
    expect(await page()).not.toContain("Wave 07 00");
  });
  it("shows the note and the reference to give", async () => {
    vi.stubEnv("PLATFORM_PAYMENT_NOTE", "Wave 07 00");
    expect(await page()).toMatch(/15\s000\sF\sCFA \/ mois/);
    expect(await page()).toContain("Wave 07 00");
    expect(await page()).toContain("Indiquez elan en référence");
  });
  it("without a note, says to contact us", async () => {
    vi.stubEnv("PLATFORM_PAYMENT_NOTE", "");
    expect(await page()).toContain(fr.billing.contact);
  });
  it("only an https note is a link", async () => {
    vi.stubEnv("PLATFORM_PAYMENT_NOTE", "https://pay.example/x");
    expect(await page()).toContain('href="https://pay.example/x"');
    vi.stubEnv("PLATFORM_PAYMENT_NOTE", "javascript:alert(1)");
    expect(await page()).not.toContain('href="javascript');
  });
  it("euros: by card, after the days already paid", async () => {
    currency = "EUR"; billing.priceMinor = 2900; vi.stubEnv("STRIPE_SECRET_KEY", "sk_test_x"); vi.stubEnv("PLATFORM_PAYMENT_NOTE", "Wave 07 00");
    expect(await page()).toContain(fr.billing.card.pay);
    expect(await page()).toContain("Premier paiement le");
    expect(await page()).not.toContain("Wave 07 00");
    billing.due = days(-2);
    expect(await page()).not.toContain("Premier paiement le");
  });
  it("paid by card: manage it", async () => {
    currency = "EUR"; billing = { ...billing, card: true }; vi.stubEnv("STRIPE_SECRET_KEY", "sk_test_x");
    expect(await page()).toContain(fr.billing.card.manage);
    expect(await page()).not.toContain(fr.billing.card.pay);
  });
  it("support sees no card button", async () => {
    currency = "EUR"; asAdmin = true; vi.stubEnv("STRIPE_SECRET_KEY", "sk_test_x");
    expect(await page()).not.toContain("<button");
  });
  it("late: since when", async () => { billing.due = days(-2); expect(await page()).toContain("À régler depuis le"); });
});
