import { z } from "zod";
import { createAdminClient } from "@/lib/supabase/admin";
import { renderIcs, type IcsEvent } from "@/lib/ics";
import { parseRange } from "@/lib/time";
import { getDictionary } from "@/lib/i18n";
import { appUrl } from "@/lib/env";

// GET /api/ics/<token>: a staff member's private calendar feed (studio_members.ics_token).
// Confirmed, completed and to-approve bookings from 30 days back to 180 days ahead, in UTC.
const DAY = 86_400_000;
const notFound = () => new Response("Not found", { status: 404, headers: { "Cache-Control": "no-store" } });

export async function GET(_request: Request, { params }: RouteContext<"/api/ics/[token]">) {
  const token = z.uuid().safeParse((await params).token);
  if (!token.success) return notFound();
  const admin = createAdminClient();
  const { data: member } = await admin.from("studio_members").select("studio_id").eq("ics_token", token.data).maybeSingle();
  if (!member) return notFound();
  const { data: studio } = await admin.from("studios").select("id, slug, name, timezone, locale").eq("id", member.studio_id).single();
  if (!studio) return notFound();

  const now = new Date();
  const from = new Date(now.getTime() - 30 * DAY);
  const to = new Date(now.getTime() + 180 * DAY);
  const [{ data: bookings }, { data: rooms }] = await Promise.all([
    admin.from("bookings").select("id, reference, during, status, guest_name, guest_phone, room_id")
      .eq("studio_id", studio.id).in("status", ["confirmed", "pending_approval", "completed"])
      .overlaps("during", `[${from.toISOString()},${to.toISOString()})`),
    admin.from("rooms").select("id, name").eq("studio_id", studio.id),
  ]);
  const roomName = new Map((rooms ?? []).map((r) => [r.id, r.name]));
  const dict = getDictionary(studio.locale === "en" ? "en" : "fr");
  const t = dict.agenda;
  const statuses = dict.bookingPage.statuses;
  const sep = studio.locale === "en" ? ": " : " : ";

  const events: IcsEvent[] = (bookings ?? []).map((b) => {
    const { start, end } = parseRange(b.during);
    const pending = b.status === "pending_approval";
    const url = `${appUrl()}/d/${studio.slug}/r/${b.reference}`;
    return {
      uid: `${b.id}@studio-booking`, start, end, url, status: pending ? "TENTATIVE" : "CONFIRMED",
      summary: `${pending ? `${t.toApprove} · ` : ""}${roomName.get(b.room_id) ?? ""} · ${b.guest_name}`,
      description: [
        b.guest_name, b.guest_phone ?? t.noPhone, `${t.reference}${sep}${b.reference}`,
        `${t.status}${sep}${statuses[b.status as keyof typeof statuses] ?? b.status}`, url,
      ].join("\n"),
    };
  });

  return new Response(renderIcs({ name: studio.name, timeZone: studio.timezone, events, now }), {
    headers: {
      "Content-Type": "text/calendar; charset=utf-8", "Cache-Control": "private, no-store",
      "Content-Disposition": `inline; filename="${studio.slug}.ics"`,
    },
  });
}
