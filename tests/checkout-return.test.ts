import { describe, expect, it } from "vitest";
import { returnView } from "@/lib/checkout-return";

const now = new Date("2027-01-16T09:00:00Z");
const later = "2027-01-16T09:05:00Z";
const earlier = "2027-01-16T08:59:00Z";
const view = (status: string, session: "open" | "complete" | "expired", holdExpiresAt: string | null = null) =>
  returnView({ status, holdExpiresAt, session }, now);

describe("returnView", () => {
  it("shows a settled booking whatever the session says", () => {
    expect(view("confirmed", "complete")).toBe("confirmed");
    expect(view("completed", "complete")).toBe("confirmed");
    expect(view("pending_approval", "complete")).toBe("requested");
  });
  it("lets the guest go back to pay while the hold runs", () => {
    expect(view("hold", "open", later)).toBe("resume");
  });
  it("waits for a payment Stripe has but the booking doesn't show yet", () => {
    expect(view("hold", "complete", later)).toBe("checking");
    expect(view("hold", "complete", earlier)).toBe("checking");
  });
  it("is over once the hold or the session is", () => {
    expect(view("hold", "open", earlier)).toBe("expired");
    expect(view("hold", "open", null)).toBe("expired");
    expect(view("hold", "expired", later)).toBe("expired");
    expect(view("expired", "open")).toBe("expired");
    expect(view("expired", "expired")).toBe("expired");
  });
  it("a payment that came too late is refunded", () => {
    expect(view("expired", "complete")).toBe("refunded");
  });
  it("a booking cancelled or declined since then is closed", () => {
    for (const s of ["cancelled_by_client", "cancelled_by_studio", "declined"]) expect(view(s, "complete")).toBe("closed");
  });
});
