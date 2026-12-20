import { describe, expect, it } from "vitest";
import { safeRedirectPath } from "@/lib/redirect";
import { decodeHostParam, SLUG_RE } from "@/lib/host";
import { quote, PricingError } from "@/lib/pricing";

const origin = "https://app.example.app";

describe("safeRedirectPath", () => {
  it.each([
    ["/d", "/d"],
    ["/d/bookings?x=1", "/d/bookings?x=1"],
    ["//evil.com", "/d"],
    ["/\\evil.com", "/d"],
    ["https://evil.com", "/d"],
    ["d", "/d"],
    ["/.//evil.com", "/d"], // normalises to //evil.com, which a browser reads as another site
    ["/x/..//evil.com", "/d"],
    ["/%2e//evil.com", "/d"],
    ["/onboarding?a=//x", "/onboarding?a=//x"],
  ])("%s -> %s", (next, expected) => expect(safeRedirectPath(next, origin)).toBe(expected));
});

describe("decodeHostParam", () => {
  it("decodes and normalises", () => expect(decodeHostParam("Studio.Example.app%3A3000")).toBe("studio.example.app"));
  it("returns null on malformed encoding", () => expect(decodeHostParam("%E0%A4%A")).toBeNull());
});

describe("SLUG_RE", () => {
  it("accepts slugs, rejects paths", () => {
    expect(SLUG_RE.test("demo-abidjan")).toBe(true);
    expect(SLUG_RE.test("../x")).toBe(false);
    expect(SLUG_RE.test("-bad")).toBe(false);
  });
});

describe("minimum deposit", () => {
  it("rejects a deposit under the provider minimum", () => {
    expect(() =>
      quote({
        offering: { id: "o3", name: "Mix", kind: "service", priceMinor: 100, durationMinutes: 60, minMinutes: null, maxMinutes: null },
        minutes: 60, addons: [], depositPercent: 30, currency: "XOF",
      }),
    ).toThrow(PricingError);
  });
});
