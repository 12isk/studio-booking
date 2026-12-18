import { describe, expect, it } from "vitest";
import { refundAgeLabel, toRefundTask } from "@/lib/refunds";

describe("toRefundTask", () => {
  it("maps a refund row and counts whole hours since it was created", () => {
    const now = new Date("2027-04-03T12:30:00Z");
    const task = toRefundTask({
      id: "r1", booking_id: "b1", amount_minor: 6000, reason: "declined", created_at: "2027-04-01T10:00:00Z",
      reference: "ABC12345", guest_name: "Awa", guest_phone: "+2250700000000", currency: "XOF",
      method: "wave", payer_phone: null,
    }, now);
    expect(task).toEqual({
      refundId: "r1", bookingId: "b1", reference: "ABC12345", guestName: "Awa", guestPhone: "+2250700000000",
      amountMinor: 6000, currency: "XOF", reason: "declined", method: "wave", payerPhone: null,
      createdAt: new Date("2027-04-01T10:00:00Z"), ageHours: 50,
    });
  });
});

describe("refundAgeLabel", () => {
  it("counts hours under two days, then days, and flags 48 h as late", () => {
    expect(refundAgeLabel(0)).toEqual({ text: "depuis 0 h", late: false });
    expect(refundAgeLabel(5)).toEqual({ text: "depuis 5 h", late: false });
    expect(refundAgeLabel(47)).toEqual({ text: "depuis 47 h", late: false });
    expect(refundAgeLabel(48)).toEqual({ text: "depuis 2 j", late: true });
    expect(refundAgeLabel(80)).toEqual({ text: "depuis 3 j", late: true });
  });
});
