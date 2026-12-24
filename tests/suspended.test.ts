import { beforeEach, describe, expect, it, vi } from "vitest";
import { fakeDb, first, type Call, type Reply } from "./fake-db";

const ROOM = "5b0d1e2a-0000-4000-8000-00000000b001";
const SESSION = "5b0d1e2a-0000-4000-8000-00000000c001";
const day = new Date(Date.now() + 7 * 86_400_000).toISOString().slice(0, 10);

let status = "live";
let db: ReturnType<typeof fakeDb>;
let insert: Reply = {};
const loadPaymentAccounts = vi.fn(async () => [
  { id: "p1", studio_id: "s1", provider: "manual", charges_enabled: true, hold_minutes: null, manual_instructions: {}, cinetpay_site_id: null, stripe_account_id: null, stripe_livemode: null },
]);
vi.mock("@/lib/env", () => ({ env: { rootDomain: "app.test", supabaseUrl: "https://db.test" }, appUrl: () => "https://app.test" }));
vi.mock("@/lib/supabase/anon", () => ({ createAnonClient: vi.fn() }));
vi.mock("@/lib/request-host", () => ({ requestStudioHost: async () => "elan.app.test", requestStudioOrigin: async () => "https://elan.app.test" }));
vi.mock("@/lib/supabase/admin", () => ({ createAdminClient: () => db.client }));
vi.mock("@/lib/email/send", () => ({ sendBookingEmail: vi.fn() }));
vi.mock("@/lib/public-booking", () => ({
  loadBusy: async () => [],
  loadPaymentAccounts,
  loadCatalog: async () => ({
    studio: {
      id: "s1", slug: "elan", name: "Élan", status, country: "CI", currency: "XOF", deposit_percent: 30, refund_rule: { tiers: [] },
      timezone: "Africa/Abidjan", locale: "fr", slot_step_minutes: 30, lead_time_minutes: 0, horizon_days: 60, buffer_minutes: 0, hold_minutes: 10,
      logo_path: null, contact_email: null, address: null,
    },
    rooms: [{ id: ROOM, name: "A", description: null, photo_path: null }],
    offerings: [{ id: SESSION, name: "Session", kind: "hourly", priceMinor: 10_000, durationMinutes: null, minMinutes: 60, maxMinutes: 600, roomId: null, description: null }],
    addons: [], hours: [1, 2, 3, 4, 5, 6, 7].map((weekday) => ({ weekday, startMinute: 0, endMinute: 1440, roomId: null })),
  }),
}));
const { isStudioClosed } = await import("@/lib/booking");
const { bookingOpen } = await import("@/lib/tenant");
const { createHold } = await import("@/app/s/[host]/reserver/actions");

const book = () => {
  const f = new FormData();
  for (const [k, v] of Object.entries({
    roomId: ROOM, offeringId: SESSION, date: day, start: `${day}T10:00:00.000Z`, minutes: "120", name: "Kader Test", phone: "0707070707", email: "delivered@resend.dev",
  })) f.set(k, v);
  return createHold({ status: "idle" }, f);
};

beforeEach(() => {
  status = "live"; insert = {};
  loadPaymentAccounts.mockClear();
  vi.spyOn(console, "error").mockImplementation(() => {});
  db = fakeDb((c: Call) => (c.table === "bookings" && first(c) === "insert" ? insert : { data: [] }));
});

describe("bookingOpen", () => {
  it("closes only a suspended studio, so a draft's preview keeps its buttons", () => {
    expect(["live", "draft", "suspended"].map((s) => bookingOpen({ status: s }))).toEqual([true, true, false]);
  });
});

it("isStudioClosed knows the database's refusal", () => {
  expect(isStudioClosed({ message: "studio_closed" })).toBe(true);
  expect(isStudioClosed({ message: "other" })).toBe(false);
  expect(isStudioClosed(null)).toBe(false);
});

describe("booking on a suspended studio", () => {
  it("is refused before anything else is read", async () => {
    status = "suspended";
    expect(await book()).toMatchObject({ status: "error", error: "closed" });
    expect(loadPaymentAccounts).not.toHaveBeenCalled();
    expect(db.calls).toEqual([]);
  });
  it("is refused by the database when the page was still cached as open, and asks for no money", async () => {
    insert = { error: { code: "P0001", message: "studio_closed" } };
    expect(await book()).toMatchObject({ status: "error", error: "closed" });
    expect(db.calls.map((c) => c.table)).not.toContain("payments");
  });
});
