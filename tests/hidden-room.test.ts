import { describe, expect, it, vi } from "vitest";
import { fakeDb } from "./fake-db";
import { roomChoices } from "@/lib/offerings";

let db: ReturnType<typeof fakeDb>;
vi.mock("@/lib/supabase/server", () => ({ createSessionClient: async () => db.client }));
const { loadCalendar } = await import("@/lib/calendar");

const rooms = [
  { id: "a", name: "A", is_active: true }, { id: "b", name: "B", is_active: false }, { id: "c", name: "C", is_active: false },
];
const from = new Date("2027-01-01T00:00:00Z"), to = new Date("2027-01-02T00:00:00Z");
const booking = (room_id: string) => ({
  id: "1", room_id, during: '["2027-01-01 10:00:00+00","2027-01-01 12:00:00+00")', status: "confirmed", guest_name: "G", reference: "R", source: "online", hold_expires_at: null,
});

describe("loadCalendar", () => {
  it("shows a hidden room only when it has a booking, so a paid one never vanishes", async () => {
    db = fakeDb((c) => ({ data: c.table === "rooms" ? rooms : c.table === "bookings" ? [booking("b")] : [] }));
    expect((await loadCalendar("s", from, to)).rooms.map((r) => [r.id, r.is_active])).toEqual([["a", true], ["b", false]]);
  });
});

describe("roomChoices", () => {
  it("offers the active rooms, plus the hidden one the service is tied to", () => {
    expect(roomChoices(rooms, "").map((r) => r.id)).toEqual(["a"]);
    expect(roomChoices(rooms, "b").map((r) => r.id)).toEqual(["a", "b"]);
    expect(roomChoices(rooms, "a").map((r) => r.id)).toEqual(["a"]);
  });
});
