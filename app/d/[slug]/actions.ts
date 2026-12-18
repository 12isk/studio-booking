"use server";
import { revalidatePath } from "next/cache";
import { redirect } from "next/navigation";
import { z } from "zod";
import { getStudioContext } from "@/lib/dashboard";
import { createSessionClient } from "@/lib/supabase/server";
import { BlockInput, ManualBooking, localSpanChecked, manualPrice } from "@/lib/manual";
import { toE164, isSlotTaken } from "@/lib/booking";
import { elapsedMinutes, localDateOf, toRange } from "@/lib/time";
import { MINOR_PER_UNIT, type Currency } from "@/lib/money";
import type { Json } from "@/lib/database.types";
import type { AddonPrice, OfferingPrice } from "@/lib/pricing";

export type FormState = { status: "idle" | "saved" | "error"; message?: "invalid" | "phone" | "taken" | "failed" | "sameTime" | "dstGap"; reference?: string };

const field = (form: FormData, k: string) => form.get(k) ?? undefined;

// Writes go through the member's own session: RLS + the staff guard triggers apply.
export async function createManualBooking(slug: string, _: FormState, form: FormData): Promise<FormState> {
  const ctx = await getStudioContext(slug);
  const parsed = ManualBooking.safeParse({
    ...Object.fromEntries(["roomId", "offeringId", "start", "end", "name", "phone", "email", "status", "price", "note"].map((k) => [k, field(form, k)])),
    addonIds: form.getAll("addonIds"),
  });
  if (!parsed.success) return { status: "error", message: "invalid" };
  const d = parsed.data;
  const span = { start: new Date(d.start), end: new Date(d.end) };
  const phone = toE164(d.phone, ctx.studio.country);
  if (!phone) return { status: "error", message: "phone" };
  const currency = ctx.studio.currency as Currency;

  const supabase = await createSessionClient();
  // Service and extras come from the studio's own rows (RLS), never from the form's labels or prices.
  const [{ data: o }, { data: extras }] = await Promise.all([
    supabase.from("offerings").select("id, name, kind, price_minor, duration_minutes, min_minutes, max_minutes, room_id")
      .eq("id", d.offeringId).eq("studio_id", ctx.studio.id).eq("is_active", true).maybeSingle(),
    d.addonIds.length
      ? supabase.from("addons").select("id, name, per_hour, price_minor").eq("studio_id", ctx.studio.id).eq("is_active", true).in("id", d.addonIds)
      : Promise.resolve({ data: [] as { id: string; name: string; per_hour: boolean; price_minor: number }[] }),
  ]);
  if (!o || (o.room_id && o.room_id !== d.roomId) || (extras ?? []).length !== d.addonIds.length) return { status: "error", message: "invalid" };
  const offering: OfferingPrice = { id: o.id, name: o.name, kind: o.kind, priceMinor: o.price_minor, durationMinutes: o.duration_minutes, minMinutes: o.min_minutes, maxMinutes: o.max_minutes };
  const addons: AddonPrice[] = (extras ?? []).map((a) => ({ id: a.id, name: a.name, perHour: a.per_hour, priceMinor: a.price_minor }));
  const computed = manualPrice(offering, addons, elapsedMinutes(span.start, span.end));
  const total = d.price === "" ? computed.totalMinor : Math.round(d.price * MINOR_PER_UNIT[currency]);

  const { data, error } = await supabase.from("bookings").insert({
    studio_id: ctx.studio.id, room_id: d.roomId, offering_id: offering.id, during: toRange(span.start, span.end), status: d.status, source: "manual",
    guest_name: d.name, guest_phone: phone, guest_email: d.email ? d.email.toLowerCase() : null, guest_note: d.note || null,
    currency, total_minor: total, deposit_minor: 0,
    price_snapshot: {
      manual: true, offeringId: offering.id, addonIds: d.addonIds, lines: computed.lines,
      computedMinor: computed.totalMinor, totalMinor: total, overridden: total !== computed.totalMinor,
    } as Json,
    refund_rule_snapshot: ctx.studio.refund_rule as Json, created_by: ctx.userId,
    confirmed_at: d.status === "confirmed" ? new Date().toISOString() : null,
  }).select("reference").single();
  if (isSlotTaken(error)) return { status: "error", message: "taken" };
  if (error || !data) { console.error("manual booking", error); return { status: "error", message: "failed" }; }
  revalidatePath(`/d/${slug}`);
  // A fresh page, not form state: the picked slot is now taken, so the step view would fall back to step 2.
  redirect(`/d/${slug}/reservation?saved=${encodeURIComponent(data.reference)}&date=${localDateOf(span.start, ctx.studio.timezone)}`);
}

export async function createBlock(slug: string, _: FormState, form: FormData): Promise<FormState> {
  const ctx = await getStudioContext(slug);
  const parsed = BlockInput.safeParse(Object.fromEntries(["roomId", "date", "start", "end", "reason"].map((k) => [k, field(form, k)])));
  if (!parsed.success) return { status: "error", message: "invalid" };
  const span = localSpanChecked(parsed.data.date, parsed.data.start, parsed.data.end, ctx.studio.timezone);
  if ("error" in span) return { status: "error", message: span.error };
  const supabase = await createSessionClient();
  const { error } = await supabase.from("blocked_slots").insert({
    studio_id: ctx.studio.id, room_id: parsed.data.roomId || null, during: toRange(span.start, span.end),
    reason: parsed.data.reason || null, created_by: ctx.userId,
  });
  if (error) { console.error("block", error); return { status: "error", message: "failed" }; }
  revalidatePath(`/d/${slug}/blocages`);
  return { status: "saved" };
}

export async function deleteBlock(slug: string, form: FormData) {
  const ctx = await getStudioContext(slug);
  const id = z.uuid().safeParse(form.get("id"));
  if (!id.success) return;
  const supabase = await createSessionClient();
  await supabase.from("blocked_slots").delete().eq("id", id.data).eq("studio_id", ctx.studio.id);
  revalidatePath(`/d/${slug}/blocages`);
}
