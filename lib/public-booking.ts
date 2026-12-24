import "server-only";
import { createAnonClient } from "@/lib/supabase/anon";
import { bookingOpen, getStudioByHost, getRooms, type PublicStudio } from "@/lib/tenant";
import { getAddons, getHours, getOfferings } from "@/lib/catalog";
import { busyFromRpc, dayWindow, sessionMinutes, slotsFor } from "@/lib/availability";
import { bookable } from "@/lib/offerings";
import type { Busy } from "@/lib/slots";
import { cacheLife, cacheTag } from "next/cache";
import { hostTag } from "@/lib/tenant";
import { createAdminClient } from "@/lib/supabase/admin";
import type { PaymentAccount } from "@/lib/payments/types";

/** Everything the public booking flow needs about one live studio (cached reads). */
export async function loadCatalog(host: string) {
  const studio = await getStudioByHost(host);
  if (!studio) return null;
  const [rooms, offerings, addons, hours] = await Promise.all([
    getRooms(host, studio.id), getOfferings(host, studio.id), getAddons(host, studio.id), getHours(host, studio.id),
  ]);
  return { studio, rooms, offerings: bookable(offerings, rooms), addons, hours };
}

/** Live busy ranges for one room around a local day. Never cached: availability changes every minute. */
export async function loadBusy(studio: PublicStudio, roomId: string, date: string): Promise<Busy[]> {
  const { from, to } = dayWindow(date, studio.timezone);
  const { data, error } = await createAnonClient().rpc("busy_ranges", {
    p_studio: studio.id, p_from: from.toISOString(), p_to: to.toISOString(),
  });
  if (error) throw error;
  return busyFromRpc(data ?? [], roomId);
}

export async function loadSlots(host: string, q: { offeringId: string; roomId: string; date: string; minutes?: number }) {
  const cat = await loadCatalog(host);
  if (!cat || !bookingOpen(cat.studio)) return null;
  const offering = cat.offerings.find((o) => o.id === q.offeringId);
  // Unknown offering or room is a bad request (404), not a fully booked day.
  if (!offering || !cat.rooms.some((r) => r.id === q.roomId)) return null;
  const minutes = sessionMinutes(offering, q.minutes);
  if (!minutes) return [];
  const busy = await loadBusy(cat.studio, q.roomId, q.date);
  return slotsFor({ date: q.date, roomId: q.roomId, minutes, rules: cat.studio, hours: cat.hours, busy, now: new Date() });
}

/** The studio's payment accounts (service role: guests can't read them under RLS).
 *  Cached per host; saving payment settings revalidates the host tag. Empty when the service role isn't configured. */
export async function loadPaymentAccounts(host: string, studioId: string): Promise<PaymentAccount[]> {
  "use cache";
  cacheTag(hostTag(host));
  cacheLife("minutes");
  let admin;
  try {
    admin = createAdminClient();
  } catch {
    return [];
  }
  const { data, error } = await admin
    .from("payment_accounts")
    .select("id, studio_id, provider, charges_enabled, hold_minutes, manual_instructions, cinetpay_site_id, stripe_account_id, stripe_livemode")
    .eq("studio_id", studioId);
  if (error) throw error;
  return data ?? [];
}
