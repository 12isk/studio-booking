import "server-only";
import type { createSessionClient } from "@/lib/supabase/server";
import type { createAdminClient } from "@/lib/supabase/admin";
import type { BookingEmailData } from "@/lib/email/templates";
import type { Locale } from "@/lib/i18n";
import { clock, dayLabel } from "@/lib/format";
import { localDateOf, parseRange } from "@/lib/time";
import type { Currency } from "@/lib/money";

export type SessionClient = Awaited<ReturnType<typeof createSessionClient>>;
export type AdminClient = ReturnType<typeof createAdminClient>;

export type BookingEmailContext = {
  to: string | null;
  locale: Locale;
  replyTo: string | null;
  fromName: string;
  data: BookingEmailData;
};

/** Everything a guest email about one booking needs, read with the staff session (RLS) or the service role
 *  (guest actions, cron). Null if not found. */
export async function bookingEmailContext(
  supabase: SessionClient | AdminClient,
  studio: { id: string; name: string; timezone: string },
  bookingId: string,
): Promise<BookingEmailContext | null> {
  const { data: b } = await supabase.from("bookings")
    .select("id, reference, guest_email, room_id, during, deposit_minor, total_minor, currency, guest_name, guest_phone")
    .eq("id", bookingId).eq("studio_id", studio.id).single();
  if (!b) return null;
  const [{ data: s }, { data: room }, { data: paid }] = await Promise.all([
    supabase.from("studios").select("name, locale, contact_email, address").eq("id", studio.id).single(),
    supabase.from("rooms").select("name").eq("id", b.room_id).single(),
    supabase.from("payments").select("provider").eq("booking_id", b.id).eq("status", "succeeded").limit(1).maybeSingle(),
  ]);
  const locale: Locale = s?.locale === "en" ? "en" : "fr";
  const { start, end } = parseRange(b.during);
  const name = s?.name ?? studio.name;
  return {
    to: b.guest_email, locale, replyTo: s?.contact_email ?? null, fromName: name,
    data: {
      studioName: name, reference: b.reference, room: room?.name ?? "",
      whenLabel: `${dayLabel(localDateOf(start, studio.timezone), locale, "long")}, ${clock(start, studio.timezone)}–${clock(end, studio.timezone)}`,
      depositMinor: b.deposit_minor, totalMinor: b.total_minor, currency: b.currency as Currency,
      guestName: b.guest_name, guestPhone: b.guest_phone, address: s?.address ?? null,
      paidByCard: paid?.provider === "stripe",
    },
  };
}
