"use server";
import { revalidatePath } from "next/cache";
import { redirect } from "next/navigation";
import { z } from "zod";
import { getStudioContext } from "@/lib/dashboard";
import { createSessionClient } from "@/lib/supabase/server";
import { staffRpcError } from "@/lib/booking-status";
import { bookingEmailContext } from "@/lib/booking-email";
import { renderEmail, type EmailKind } from "@/lib/email/templates";
import { sendBookingEmail } from "@/lib/email/send";

const BookingId = z.uuid();
const Reason = z.string().trim().max(300).optional();

type Act = "approve" | "decline" | "cancel";
const RESULT: Record<Act, string> = { approve: "confirmed", decline: "declined", cancel: "cancelled" };
const EMAIL: Record<Act, EmailKind> = { approve: "booking_confirmed", decline: "request_declined", cancel: "booking_cancelled" };
const REFUND_REASON: Record<Act, string> = { approve: "", decline: "declined", cancel: "studio_cancel" };

// Each RPC runs as the signed-in member (is_member decides) and writes the refund row itself.
async function act(slug: string, form: FormData, kind: Act) {
  const ctx = await getStudioContext(slug);
  const id = BookingId.safeParse(form.get("bookingId"));
  if (!id.success) redirect(`/d/${slug}`);
  const bookingId = id.data;

  const supabase = await createSessionClient();
  const { data: row } = await supabase.from("bookings").select("reference")
    .eq("id", bookingId).eq("studio_id", ctx.studio.id).maybeSingle();
  if (!row) redirect(`/d/${slug}`);
  const page = `/d/${slug}/r/${row.reference}`;
  const parsedReason = Reason.safeParse(form.get("reason") || undefined);
  if (!parsedReason.success) redirect(`${page}?result=invalid`);
  const reason = parsedReason.data;

  const { data: outcome, error } = kind === "approve"
    ? await supabase.rpc("approve_request", { p_booking: bookingId })
    : kind === "decline"
      ? await supabase.rpc("decline_request", { p_booking: bookingId, p_reason: reason ?? null })
      : await supabase.rpc("cancel_booking_by_studio", { p_booking: bookingId, p_reason: reason ?? null });
  if (error) {
    console.error(`${kind} booking`, error);
    redirect(`${page}?result=${staffRpcError(error.message)}`);
  }
  const refunded = outcome === "manual_required" || outcome === "pending";

  // The change is saved: an email problem must not show staff an error.
  try {
    const mail = await bookingEmailContext(supabase, ctx.studio, bookingId);
    if (mail?.to) {
      let refundMinor: number | undefined;
      if (refunded) {
        const { data: r } = await supabase.from("refunds").select("amount_minor")
          .eq("booking_id", bookingId).eq("reason", REFUND_REASON[kind])
          .order("created_at", { ascending: false }).limit(1).maybeSingle();
        refundMinor = r?.amount_minor;
      }
      await sendBookingEmail({
        studioId: ctx.studio.id, bookingId, kind: EMAIL[kind], to: mail.to, replyTo: mail.replyTo, fromName: mail.fromName,
        content: renderEmail(EMAIL[kind], { ...mail.data, refundMinor, reason }, mail.locale),
      });
    }
  } catch (e) {
    console.error(`${kind} booking email`, e);
  }

  revalidatePath(`/d/${slug}`, "layout");
  redirect(`${page}?result=${RESULT[kind]}${refunded ? "&refund=1" : ""}`);
}

export async function approveRequest(slug: string, form: FormData) { await act(slug, form, "approve"); }
export async function declineRequest(slug: string, form: FormData) { await act(slug, form, "decline"); }
export async function cancelBooking(slug: string, form: FormData) { await act(slug, form, "cancel"); }
