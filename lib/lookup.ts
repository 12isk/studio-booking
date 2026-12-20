import "server-only";
import { randomUUID } from "node:crypto";
import { cookies } from "next/headers";
import { after } from "next/server";
import { createAdminClient } from "@/lib/supabase/admin";
import { toE164 } from "@/lib/booking";
import { parseRange } from "@/lib/time";
import type { Currency } from "@/lib/money";
import { studioLogoUrl } from "@/lib/booking-email";
import { renderLookupCodeEmail } from "@/lib/email/templates";
import { sendBookingEmail } from "@/lib/email/send";
import {
  CODE_TTL_MINUTES, codeHash, newCode, newSessionToken, SESSION_COOKIE, sha256Hex,
} from "@/lib/lookup-code";

// Guests have no accounts: everything here runs with the service role, always filtered by the studio
// resolved from the request host. lookup_codes has RLS on and no policies.

const MAX_ADDRESSES = 3;

type LookupStudio = { id: string; name: string; country: string; locale: string | null; contact_email: string | null; logo_path: string | null; address: string | null };

/** Emails a code to the addresses on this phone's bookings at this studio. Whether or not the phone has
 *  bookings, it does the same visible work: one code row (nobody receives it when there is no address, so
 *  later answers — wrong, locked, expired — are the same) and the emails go out after the response, so the
 *  timing doesn't tell either. Returns the E.164 phone, or null if it can't be parsed. */
export async function requestLookupCode(studio: LookupStudio, rawPhone: string): Promise<{ phone: string | null }> {
  const phone = toE164(rawPhone, studio.country);
  if (!phone) return { phone: null };
  const admin = createAdminClient();

  const { data: rows, error } = await admin.from("bookings").select("guest_email")
    .eq("studio_id", studio.id).eq("guest_phone", phone).not("guest_email", "is", null)
    .order("created_at", { ascending: false }).limit(50);
  if (error) throw error;
  const emails = [...new Set((rows ?? []).map((r) => r.guest_email!.toLowerCase()))].slice(0, MAX_ADDRESSES);

  // At most CODES_PER_HOUR per phone and studio, counted under a lock in the database.
  const id = randomUUID();
  const code = newCode();
  const { data: issued, error: issueError } = await admin.rpc("issue_lookup_code", {
    p_id: id, p_studio: studio.id, p_phone: phone, p_hash: codeHash(id, code),
    p_expires: new Date(Date.now() + CODE_TTL_MINUTES * 60_000).toISOString(),
  });
  if (issueError) throw issueError;
  if (!issued || emails.length === 0) return { phone };

  const content = renderLookupCodeEmail({
    studioName: studio.name, code, logoUrl: studioLogoUrl(studio.logo_path), address: studio.address, canReply: Boolean(studio.contact_email),
  }, studio.locale === "en" ? "en" : "fr");
  after(() => Promise.all(emails.map((to, i) => sendBookingEmail({
    studioId: studio.id, bookingId: null, kind: "lookup_code", to, replyTo: studio.contact_email,
    fromName: studio.name, content, idempotencyKey: `lookup:${id}:${i}`,
  }))));
  return { phone };
}

export type VerifyResult = { ok: true; token: string } | { ok: false; error: "wrong" | "locked" | "expired" };

/** Checks a code against the newest unused code of this phone. On success the code row becomes the session. */
export async function verifyLookupCode(studioId: string, phone: string, code: string): Promise<VerifyResult> {
  const admin = createAdminClient();
  const { data: row, error } = await admin.from("lookup_codes").select("id")
    .eq("studio_id", studioId).eq("phone", phone).is("consumed_at", null)
    .order("created_at", { ascending: false }).limit(1).maybeSingle();
  if (error) throw error;
  if (!row) return { ok: false, error: "wrong" }; // same as a wrong code: never hint that no code exists
  const token = newSessionToken();
  const { data, error: rpcError } = await admin.rpc("verify_lookup_code", {
    p_lookup: row.id, p_code_hash: codeHash(row.id, code), p_session_hash: sha256Hex(token),
  });
  if (rpcError) throw rpcError;
  if (data === "ok") return { ok: true, token };
  return { ok: false, error: data === "wrong" || data === "locked" ? data : "expired" };
}

/** The phone of the guest's lookup session on this studio, or null (no cookie, expired, other studio). */
export async function readLookupSession(studioId: string): Promise<{ phone: string } | null> {
  const token = (await cookies()).get(SESSION_COOKIE)?.value;
  if (!token) return null;
  const { data, error } = await createAdminClient().from("lookup_codes").select("phone")
    .eq("session_hash", sha256Hex(token)).eq("studio_id", studioId)
    .gt("session_expires_at", new Date().toISOString()).maybeSingle();
  if (error) throw error;
  return data ? { phone: data.phone } : null;
}

export type GuestBooking = {
  id: string; reference: string; status: string; start: Date; end: Date; room: string; service: string | null;
  totalMinor: number; depositMinor: number; paidMinor: number; currency: Currency; refundRuleSnapshot: unknown;
  guestEmail: string | null;
};

const LISTED = ["hold", "pending_approval", "confirmed", "cancelled_by_client", "cancelled_by_studio", "declined"] as const;

/** This phone's bookings at this studio that haven't ended, soonest first. */
export async function loadGuestBookings(studioId: string, phone: string, now: Date): Promise<GuestBooking[]> {
  const admin = createAdminClient();
  const { data: rows, error } = await admin.from("bookings")
    .select("id, reference, status, during, room_id, offering_id, total_minor, deposit_minor, currency, refund_rule_snapshot, guest_email")
    .eq("studio_id", studioId).eq("guest_phone", phone).in("status", [...LISTED])
    .order("during", { ascending: true }).limit(50);
  if (error) throw error;
  const live = (rows ?? []).map((r) => ({ r, ...parseRange(r.during) })).filter((x) => x.end.getTime() > now.getTime());
  if (live.length === 0) return [];

  const ids = live.map((x) => x.r.id);
  const roomIds = [...new Set(live.map((x) => x.r.room_id))];
  const offeringIds = [...new Set(live.map((x) => x.r.offering_id).filter((v): v is string => !!v))];
  const [pays, rooms, offerings] = await Promise.all([
    admin.from("payments").select("booking_id, amount_minor").in("booking_id", ids).eq("status", "succeeded")
      .order("succeeded_at", { ascending: false, nullsFirst: false }),
    admin.from("rooms").select("id, name").eq("studio_id", studioId).in("id", roomIds),
    offeringIds.length
      ? admin.from("offerings").select("id, name").eq("studio_id", studioId).in("id", offeringIds)
      : Promise.resolve({ data: [] as { id: string; name: string }[], error: null }),
  ]);
  for (const q of [pays, rooms, offerings]) if (q.error) throw q.error;
  const paid = new Map<string, number>();
  // Latest succeeded payment, the one cancel_booking_by_client refunds from.
  for (const p of pays.data ?? []) if (!paid.has(p.booking_id)) paid.set(p.booking_id, p.amount_minor);
  const roomName = new Map((rooms.data ?? []).map((r) => [r.id, r.name]));
  const offeringName = new Map((offerings.data ?? []).map((o) => [o.id, o.name]));

  return live.map(({ r, start, end }) => ({
    id: r.id, reference: r.reference, status: r.status, start, end,
    room: roomName.get(r.room_id) ?? "", service: r.offering_id ? offeringName.get(r.offering_id) ?? null : null,
    totalMinor: r.total_minor, depositMinor: r.deposit_minor, paidMinor: paid.get(r.id) ?? 0,
    currency: r.currency as Currency, refundRuleSnapshot: r.refund_rule_snapshot, guestEmail: r.guest_email,
  }));
}
