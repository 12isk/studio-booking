"use server";
import { revalidatePath } from "next/cache";
import { redirect } from "next/navigation";
import { z } from "zod";
import { getStudioContext } from "@/lib/dashboard";
import { createSessionClient } from "@/lib/supabase/server";
import { MANUAL_METHODS } from "@/lib/payments/manual";
import { renderEmail } from "@/lib/email/templates";
import { sendBookingEmail } from "@/lib/email/send";
import { bookingEmailContext } from "@/lib/booking-email";

const Confirm = z.object({
  bookingId: z.uuid(),
  method: z.enum(MANUAL_METHODS),
  reference: z.string().trim().max(80).optional(),
});
const Release = z.object({ bookingId: z.uuid() });

const back = (slug: string, result: string, ref?: string) =>
  redirect(`/d/${slug}/acomptes?result=${result}${ref ? `&ref=${encodeURIComponent(ref)}` : ""}`);

const RPC_ERRORS = ["not_allowed", "not_hold", "started", "no_manual_payment"] as const;
const rpcError = (message: string | undefined) => RPC_ERRORS.find((k) => message?.includes(k)) ?? "failed";

// The RPC runs as the signed-in member, so is_member() decides; it then calls apply_payment_success().
export async function confirmDeposit(slug: string, form: FormData) {
  const ctx = await getStudioContext(slug);
  const parsed = Confirm.safeParse({ bookingId: form.get("bookingId"), method: form.get("method"), reference: form.get("reference") || undefined });
  if (!parsed.success) back(slug, "invalid");
  const { bookingId, method, reference } = parsed.data!;

  const supabase = await createSessionClient();
  const { data: outcome, error } = await supabase.rpc("confirm_manual_deposit", {
    p_booking: bookingId, p_method: method, p_reference: reference ?? null,
  });
  if (error) { console.error("confirm_manual_deposit", error); back(slug, rpcError(error.message)); }

  const mail = await bookingEmailContext(supabase, ctx.studio, bookingId).catch(() => null);

  // The deposit is recorded: an email problem must not show staff an error.
  try {
    if (mail?.to && (outcome === "confirmed" || outcome === "pending_approval")) {
      const kind = outcome === "confirmed" ? "booking_confirmed" : "request_received";
      await sendBookingEmail({
        studioId: ctx.studio.id, bookingId, kind, to: mail.to, replyTo: mail.replyTo, fromName: mail.fromName,
        content: renderEmail(kind, mail.data, mail.locale),
      });
    }
  } catch (e) {
    console.error("confirmDeposit email", e);
  }

  revalidatePath(`/d/${slug}`, "layout");
  back(slug, String(outcome), mail?.data.reference);
}

export async function releaseHold(slug: string, form: FormData) {
  await getStudioContext(slug);
  const parsed = Release.safeParse({ bookingId: form.get("bookingId") });
  if (!parsed.success) back(slug, "invalid");
  const supabase = await createSessionClient();
  const { error } = await supabase.rpc("release_manual_hold", { p_booking: parsed.data!.bookingId });
  if (error) { console.error("release_manual_hold", error); back(slug, rpcError(error.message)); }
  revalidatePath(`/d/${slug}`, "layout");
  back(slug, "released");
}
