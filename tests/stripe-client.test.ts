import { afterEach, describe, expect, it, vi } from "vitest";
import { stripeClient, stripeMode } from "@/lib/payments/stripe-client";

afterEach(() => vi.unstubAllEnvs());

describe("stripeMode", () => {
  it("reads the mode from the key's prefix", () => {
    expect(stripeMode("sk_live_x")).toBe("live");
    expect(stripeMode("rk_test_x")).toBe("test");
  });
  it("is null without a secret key", () => {
    expect(stripeMode("")).toBeNull();
    expect(stripeMode("pk_test_x")).toBeNull();
  });
  it("defaults to STRIPE_SECRET_KEY", () => {
    vi.stubEnv("STRIPE_SECRET_KEY", "sk_test_x");
    expect(stripeMode()).toBe("test");
  });
});

describe("stripeClient", () => {
  it("throws without a key", () => {
    vi.stubEnv("STRIPE_SECRET_KEY", "");
    expect(() => stripeClient()).toThrow("stripe_not_configured");
  });
});
