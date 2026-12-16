"use server";
import { headers } from "next/headers";
import { normalizeHost } from "@/lib/host";
import { HoldInput, holdLimitReached, isSlotTaken, planHold, type HoldError } from "@/lib/booking";
import { loadBusy, loadCatalog } from "@/lib/public-booking";
import { createAdminClient } from "@/lib/supabase/admin";
import type { Currency } from "@/lib/money";

export type HoldState =
  | { status: "idle" }
  | { status: "error"; error: HoldError }
  | { status: "held"; reference: string; start: string; end: string; totalMinor: number; depositMinor: number; currency: Currency };

export async function createHold(_: HoldState, form: FormData): Promise<HoldState> {
  const parsed = HoldInput.safeParse({
    roomId: form.get("roomId"), offeringId: form.get("offeringId"), date: form.get("date"), start: form.get("start"),
    minutes: form.get("minutes") || undefined, addonIds: form.getAll("addonIds"),
    name: form.get("name"), phone: form.get("phone"), email: form.get("email"), note: form.get("note") || undefined,
  });
  if (!parsed.success) return { status: "error", error: "invalid" };

  // The studio comes from the host the guest is on, never from the form.
  const host = normalizeHost((await headers()).get("host"));
  const cat = await loadCatalog(host);
  if (!cat) return { status: "error", error: "unavailable" };

  const busy = await loadBusy(cat.studio, parsed.data.roomId, parsed.data.date);
  const result = planHold(parsed.data, {
    studio: { ...cat.studio, currency: cat.studio.currency as Currency },
    roomIds: cat.rooms.map((r) => r.id), offerings: cat.offerings, addons: cat.addons, hours: cat.hours, busy, now: new Date(),
  });
  if (!result.ok) return { status: "error", error: result.error };

  let admin;
  try {
    admin = createAdminClient();
  } catch (e) {
    console.error("createHold: service role not configured", e);
    return { status: "error", error: "unavailable" };
  }
  const row = result.plan.row;
  const { data: recent, error: recentError } = await admin
    .from("bookings").select("status, hold_expires_at, created_at")
    .eq("studio_id", row.studio_id).eq("source", "online")
    .or(`guest_phone.eq.${row.guest_phone},guest_email.eq.${row.guest_email}`)
    .gte("created_at", new Date(Date.now() - 3_600_000).toISOString());
  if (recentError) { console.error("createHold limit check", recentError); return { status: "error", error: "unavailable" }; }
  if (holdLimitReached(recent ?? [], new Date())) return { status: "error", error: "limit" };

  const { data, error } = await admin.from("bookings").insert(row).select("reference").single();
  if (isSlotTaken(error)) return { status: "error", error: "slot_taken" };
  if (error || !data) {
    console.error("createHold insert failed", error);
    return { status: "error", error: "unavailable" };
  }
  return {
    status: "held", reference: data.reference, start: result.plan.start.toISOString(), end: result.plan.end.toISOString(),
    totalMinor: result.plan.quote.totalMinor, depositMinor: result.plan.quote.depositMinor, currency: result.plan.quote.currency,
  };
}
