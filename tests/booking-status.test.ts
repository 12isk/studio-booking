import { describe, expect, it } from "vitest";
import { requestDeadline, staffActions, staffRpcError } from "@/lib/booking-status";

const now = new Date("2027-04-01T10:00:00Z");
const in2h = new Date("2027-04-01T12:00:00Z");
const past1h = new Date("2027-04-01T09:00:00Z");

describe("staffActions", () => {
  it("a future request can be approved or declined", () => {
    expect(staffActions("pending_approval", in2h, now)).toEqual({ approve: true, decline: true, cancel: false });
  });
  it("a started request can only be declined", () => {
    expect(staffActions("pending_approval", past1h, now)).toEqual({ approve: false, decline: true, cancel: false });
  });
  it("a future confirmed booking can be cancelled", () => {
    expect(staffActions("confirmed", in2h, now)).toEqual({ approve: false, decline: false, cancel: true });
  });
  it("a started confirmed booking allows nothing", () => {
    expect(staffActions("confirmed", past1h, now)).toEqual({ approve: false, decline: false, cancel: false });
  });
  it("closed and held bookings allow nothing", () => {
    const none = { approve: false, decline: false, cancel: false };
    expect(staffActions("cancelled_by_studio", in2h, now)).toEqual(none);
    expect(staffActions("hold", in2h, now)).toEqual(none);
  });
});

describe("staffRpcError", () => {
  it("maps RPC error messages to result keys", () => {
    expect(staffRpcError("ERROR: not_pending")).toBe("not_pending");
    expect(staffRpcError("started")).toBe("started");
    expect(staffRpcError("not_confirmed")).toBe("not_confirmed");
    expect(staffRpcError("not_allowed")).toBe("not_allowed");
    expect(staffRpcError("something else")).toBe("failed");
    expect(staffRpcError(undefined)).toBe("failed");
  });
});

describe("requestDeadline", () => {
  it("is the expiry when it comes before the session", () => {
    expect(requestDeadline(new Date("2027-04-01T11:00:00Z"), in2h)).toEqual(new Date("2027-04-01T11:00:00Z"));
  });
  it("is the session start when the expiry is later (the request is declined at the start)", () => {
    expect(requestDeadline(new Date("2027-04-02T10:00:00Z"), in2h)).toEqual(in2h);
  });
  it("is the session start when there is no expiry", () => {
    expect(requestDeadline(null, in2h)).toEqual(in2h);
  });
});
