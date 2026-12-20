import { expect, it, vi } from "vitest";
import { bookingEmailContext } from "@/lib/booking-email";
import { fakeDb } from "./fake-db";

vi.mock("@/lib/env", () => ({ env: { supabaseUrl: "https://db.test" }, studioUrl: (slug: string) => `https://${slug}.app.test` }));

const run = (provider: string | null) => bookingEmailContext(fakeDb((c) => ({
  bookings: { data: { id: "b1", reference: "R", guest_email: "g@example.invalid", room_id: "r1", during: '["2027-01-16 09:00:00+00","2027-01-16 10:00:00+00")',
    deposit_minor: 1200, total_minor: 4000, currency: "EUR", guest_name: "G", guest_phone: null } },
  payments: { data: provider ? { provider } : null },
})[c.table] ?? { data: { slug: "akan", name: "S", logo_path: "s1/logo-a.webp", contact_email: null } }).client as Parameters<typeof bookingEmailContext>[0], { id: "s1", name: "S", timezone: "Europe/Paris" }, "b1");

it("knows whether the deposit was paid by card", async () => {
  expect((await run("stripe"))?.data.paidByCard).toBe(true);
  expect((await run("manual"))?.data.paidByCard).toBe(false);
  expect((await run(null))?.data.paidByCard).toBe(false);
});

it("gives the ticket its date, time, logo and the guest's link", async () => {
  expect((await run(null))?.data).toMatchObject({
    dateLabel: "samedi 16 janvier", timeLabel: "10:00–11:00", logoUrl: "https://db.test/storage/v1/object/public/branding/s1/logo-a.webp",
    bookingUrl: "https://akan.app.test/mes-reservations", canReply: false,
  });
});
