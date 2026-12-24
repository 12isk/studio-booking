import { describe, expect, it } from "vitest";
import { adminDoor, byAttention, codeStatus, showsCodeForm, studioFlags } from "@/lib/admin-rules";

describe("adminDoor", () => {
  it.each([
    [false, "none", "signin"], [false, "ok", "signin"],
    [true, "none", "notFound"], [true, "needs_code", "verify"], [true, "ok", "open"],
    [true, "", "notFound"], [true, "OK", "notFound"],
  ] as const)("signed in %s, state %j: %s", (signedIn, state, door) => expect(adminDoor(signedIn, state)).toBe(door));
});

describe("showsCodeForm", () => {
  it("asks for the code until the session is strong", () => expect(showsCodeForm("needs_code", "aal1", false)).toBe(true));
  it("lets a passkey session through", () => expect(showsCodeForm("ok", "aal1", false)).toBe(false));
  it("still asks a passkey session when a page needs the code itself", () => expect(showsCodeForm("ok", "aal1", true)).toBe(true));
  it("never asks twice", () => expect(showsCodeForm("ok", "aal2", true)).toBe(false));
});

const now = new Date("2027-01-10T12:00:00Z");
const ago = (h: number) => new Date(now.getTime() - h * 3_600_000);

const free = { priceMinor: null, due: null, card: false, autoSuspended: false };

describe("studioFlags", () => {
  const s = (o: object) => ({ status: "draft", doneForYou: false, stepAt: ago(73), overdueRefunds: 0, billing: free, ...o });
  it.each([
    ["a draft that stopped 73 h ago", s({}), ["stuck"]],
    ["one that moved 71 h ago", s({ stepAt: ago(71) }), []],
    ["a live studio", s({ status: "live" }), []],
    ["a studio we set up ourselves", s({ doneForYou: true }), []],
    ["one from before steps were dated", s({ stepAt: null }), []],
    ["a late refund", s({ status: "live", overdueRefunds: 1 }), ["refunds"]],
    ["both", s({ overdueRefunds: 2 }), ["stuck", "refunds"]],
    ["a late subscription", s({ status: "live", billing: { ...free, priceMinor: 15000, due: ago(1) } }), ["unpaid"]],
    ["one closed for it", s({ status: "suspended", billing: { ...free, priceMinor: 15000, due: ago(900), autoSuspended: true } }), ["unpaid"]],
    ["one that paid but can't reopen", s({ status: "suspended", billing: { ...free, priceMinor: 15000, due: ago(-400), autoSuspended: true } }), ["blocked"]],
    ["one due in 3 days", s({ status: "live", billing: { ...free, priceMinor: 15000, due: ago(-72) } }), []],
  ])("%s", (_, studio, flags) => expect(studioFlags(studio, now)).toEqual(flags));
});

describe("codeStatus", () => {
  const c = (o: object) => ({ claimed: false, studioSlug: null, expiresAt: ago(-1), ...o });
  it.each([
    ["attached to a studio, even expired", c({ claimed: true, studioSlug: "elan", expiresAt: ago(1) }), "used"],
    ["claimed, even expired", c({ claimed: true, expiresAt: ago(1) }), "claimed"],
    ["expired", c({ expiresAt: ago(1) }), "expired"],
    ["expiring now", c({ expiresAt: now }), "expired"],
    ["otherwise", c({}), "free"],
  ])("%s", (_, code, status) => expect(codeStatus(code, now)).toBe(status));
});

describe("byAttention", () => {
  it("puts flagged studios first, then sorts by name", () => {
    const row = (name: string, flags: ("stuck" | "refunds")[]) => ({ name, flags });
    expect([row("Zed", []), row("Élan", []), row("Mix", ["refunds"]), row("Abc", ["stuck"])].sort(byAttention).map((r) => r.name))
      .toEqual(["Abc", "Mix", "Élan", "Zed"]);
  });
});
