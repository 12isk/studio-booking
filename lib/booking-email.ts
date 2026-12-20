import "server-only";
import type { createSessionClient } from "@/lib/supabase/server";
import type { createAdminClient } from "@/lib/supabase/admin";
import type { BookingEmailData } from "@/lib/email/templates";
import type { Locale } from "@/lib/i18n";
import { env, studioUrl } from "@/lib/env";
import { clock, dayLabel } from "@/lib/format";
import { coverPublicUrl } from "@/lib/studio-page";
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

/** The ticket's date and time, in the studio's time zone. */
export const sessionLabels = (start: Date, end: Date, timezone: string, locale: Locale) => ({
  dateLabel: dayLabel(localDateOf(start, timezone), locale, "long"), timeLabel: `${clock(start, timezone)}–${clock(end, timezone)}`,
});

export const studioLogoUrl = (path: string | null | undefined) => (path ? coverPublicUrl(env.supabaseUrl, path) : null);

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
    supabase.from("studios").select("slug, name, locale, contact_email, address, logo_path").eq("id", studio.id).single(),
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
      ...sessionLabels(start, end, studio.timezone, locale),
      logoUrl: studioLogoUrl(s?.logo_path), canReply: Boolean(s?.contact_email),
      bookingUrl: s?.slug ? `${studioUrl(s.slug)}/mes-reservations` : undefined,
      depositMinor: b.deposit_minor, totalMinor: b.total_minor, currency: b.currency as Currency,
      guestName: b.guest_name, guestPhone: b.guest_phone, address: s?.address ?? null,
      paidByCard: paid?.provider === "stripe",
    },
  };
}
