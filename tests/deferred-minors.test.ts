import { describe, expect, it } from "vitest";
import { cancelReasonLabel, openRequests, resultTone } from "@/lib/booking-status";
import { refundKept } from "@/lib/refunds";
import { toPendingDeposit } from "@/lib/deposits";
import { renderEmail, type BookingEmailData } from "@/lib/email/templates";
import { previewSlug, studioHostFor } from "@/lib/host";

describe("resultTone", () => {
  it("errors read as errors, successes as successes", () => {
    for (const k of ["not_allowed", "not_pending", "not_confirmed", "started", "failed", "invalid", "not_hold",
                     "no_manual_payment", "bad_method"]) expect(resultTone(k)).toBe("error");
    for (const k of ["confirmed", "declined", "cancelled", "released", "duplicate", "done", "pending_approval",
                     "refund_late_payment", "refund_late_started"]) expect(resultTone(k)).toBe("ok");
  });
});

describe("cancelReasonLabel", () => {
  const labels = { requestExpired: "Demande expirée (pas de réponse à temps)" };
  it("shows the expiry code as words and staff text as typed", () => {
    expect(cancelReasonLabel("request_expired", labels)).toBe("Demande expirée (pas de réponse à temps)");
    expect(cancelReasonLabel("Studio fermé", labels)).toBe("Studio fermé");
    expect(cancelReasonLabel(null, labels)).toBeNull();
  });
});

describe("openRequests", () => {
  it("drops requests whose deadline passed (expired or started) before the cron declines them", () => {
    const now = new Date("2027-01-10T12:00:00Z");
    const rows = [
      { reference: "A", deadline: new Date("2027-01-10T11:59:00Z") },
      { reference: "B", deadline: new Date("2027-01-10T12:00:00Z") },
      { reference: "C", deadline: new Date("2027-01-10T12:01:00Z") },
    ];
    expect(openRequests(rows, now).map((r) => r.reference)).toEqual(["C"]);
  });
});

describe("refundKept", () => {
  it("a 0 % refund means the deposit was kept", () => {
    expect(refundKept({ amount_minor: 0, status: "succeeded" })).toBe(true);
    expect(refundKept({ amount_minor: 3000, status: "succeeded" })).toBe(false);
    expect(refundKept({ amount_minor: 3000, status: "manual_required" })).toBe(false);
  });
});

describe("toPendingDeposit", () => {
  const row = {
    id: "b1", reference: "AB12", guest_name: "G", guest_phone: "+225", room: "A", during: "[2027-01-10 10:00:00+00,2027-01-10 11:00:00+00)",
    status: "expired", hold_expires_at: "2027-01-09T10:00:00Z", deposit_minor: 6000, currency: "XOF",
  };
  it("a hold staff released is flagged released (and expired)", () => {
    const d = toPendingDeposit({ ...row, payment_status: "failed" }, new Date("2027-01-09T12:00:00Z"));
    expect(d.released).toBe(true);
    expect(d.expired).toBe(true);
  });
  it("a hold that ran out is expired, not released", () => {
    const d = toPendingDeposit({ ...row, payment_status: "expired" }, new Date("2027-01-09T12:00:00Z"));
    expect(d.released).toBe(false);
    expect(d.expired).toBe(true);
  });
});

describe("booking_confirmed email", () => {
  const data: BookingEmailData = {
    studioName: "AKANMUSIK", reference: "AB12CD34", room: "Cabine A", dateLabel: "samedi 16 janvier", timeLabel: "10:00–13:00",
    depositMinor: 0, totalMinor: 45_000, currency: "XOF", guestName: "Kader", guestPhone: null,
  };
  it("doesn't claim a deposit was received when there was none", () => {
    const fr = renderEmail("booking_confirmed", data, "fr");
    expect(fr.text).not.toMatch(/acompte/i);
    expect(fr.text).toContain("Votre session est confirmée");
    const en = renderEmail("booking_confirmed", data, "en");
    expect(en.text).not.toMatch(/deposit/i);
  });
  it("still says so when a deposit was paid", () => {
    expect(renderEmail("booking_confirmed", { ...data, depositMinor: 13_500 }, "fr").text).toContain("Nous avons bien reçu votre acompte.");
  });
});

describe("preview studio (vercel previews)", () => {
  const host = "studio-booking-git-x.vercel.app";
  it("?studio= picks the studio and remembers it", () => {
    expect(previewSlug(host, "/", "demo-abidjan", null)).toEqual({ slug: "demo-abidjan", cookie: "set" });
  });
  it("the remembered studio follows to /reserver and /mes-reservations", () => {
    expect(previewSlug(host, "/reserver", null, "demo-abidjan")).toEqual({ slug: "demo-abidjan", cookie: "keep" });
    expect(previewSlug(host, "/mes-reservations", null, "demo-abidjan")).toEqual({ slug: "demo-abidjan", cookie: "keep" });
  });
  it("app pages stay the app", () => {
    for (const p of ["/d", "/d/demo-abidjan", "/connexion", "/auth/callback", "/api/cron/tick", "/onboarding", "/admin"]) {
      expect(previewSlug(host, p, null, "demo-abidjan")).toEqual({ slug: null, cookie: "keep" });
    }
  });
  it("?studio= on an app path leaves the app alone (no rewrite to the studio site)", () => {
    for (const p of ["/d", "/d/demo-abidjan", "/connexion", "/auth/callback", "/onboarding", "/admin"]) {
      expect(previewSlug(host, p, "demo-abidjan", null)).toEqual({ slug: null, cookie: "keep" });
    }
    expect(previewSlug(host, "/d", "off", "demo-abidjan")).toEqual({ slug: null, cookie: "clear" });
  });
  it("?studio=off forgets it; bad slugs and other hosts are ignored", () => {
    expect(previewSlug(host, "/", "off", "demo-abidjan")).toEqual({ slug: null, cookie: "clear" });
    expect(previewSlug(host, "/", "Bad Slug!", null)).toEqual({ slug: null, cookie: "keep" });
    expect(previewSlug(host, "/", null, "Bad Slug!")).toEqual({ slug: null, cookie: "keep" });
    expect(previewSlug("app.example.com", "/", "demo-abidjan", "demo-abidjan")).toEqual({ slug: null, cookie: "keep" });
  });
  it("server actions resolve the previewed studio from the cookie", () => {
    expect(studioHostFor(host, "demo-abidjan", "example.com")).toBe("demo-abidjan.example.com");
    expect(studioHostFor(host, null, "example.com")).toBe(host);
    expect(studioHostFor("demo-abidjan.example.com", "other", "example.com")).toBe("demo-abidjan.example.com");
  });
});
