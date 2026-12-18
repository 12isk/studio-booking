"use server";
import { cookies } from "next/headers";
import { redirect } from "next/navigation";
import { z } from "zod";
import { requestStudioHost } from "@/lib/request-host";
import { loadCatalog } from "@/lib/public-booking";
import { createAdminClient } from "@/lib/supabase/admin";
import { readLookupSession, requestLookupCode, verifyLookupCode } from "@/lib/lookup";
import { CodeInput, SESSION_COOKIE, SESSION_MINUTES, sha256Hex } from "@/lib/lookup-code";
import { bookingEmailContext, type SessionClient } from "@/lib/booking-email";
import { renderEmail } from "@/lib/email/templates";
import { sendBookingEmail } from "@/lib/email/send";
import { appUrl } from "@/lib/env";

export type LookupState =
  | { step: "phone"; error?: "phone" | "failed" }
  | { step: "code"; phone: string; error?: "wrong" | "locked" | "expired" | "invalid" | "failed" };

const PAGE = "/mes-reservations";

// The studio always comes from the host the guest is on, never from the form.
async function currentStudio() {
  const host = await requestStudioHost();
  const cat = host ? await loadCatalog(host) : null;
  return cat?.studio ?? null;
}

const PhoneInput = z.string().trim().min(6).max(30);

export async function sendCode(_: LookupState, form: FormData): Promise<LookupState> {
  const studio = await currentStudio();
  const raw = PhoneInput.safeParse(form.get("phone"));
  if (!studio || !raw.success) return { step: "phone", error: "phone" };
  try {
    // Same answer whether or not the phone has bookings: nothing here tells a stranger who booked.
    const { phone } = await requestLookupCode(studio, raw.data);
    if (!phone) return { step: "phone", error: "phone" };
    return { step: "code", phone };
  } catch (e) {
    console.error("lookup sendCode", e);
    return { step: "phone", error: "failed" };
  }
}

export async function checkCode(_: LookupState, form: FormData): Promise<LookupState> {
  const studio = await currentStudio();
  const phone = z.string().regex(/^\+[1-9][0-9]{6,14}$/).safeParse(form.get("phone"));
  if (!studio || !phone.success) return { step: "phone" };
  const code = CodeInput.safeParse(form.get("code"));
  if (!code.success) return { step: "code", phone: phone.data, error: "invalid" };
  let result;
  try {
    result = await verifyLookupCode(studio.id, phone.data, code.data);
  } catch (e) {
    console.error("lookup checkCode", e);
    return { step: "code", phone: phone.data, error: "failed" };
  }
  if (!result.ok) return { step: "code", phone: phone.data, error: result.error };
  (await cookies()).set(SESSION_COOKIE, result.token, {
    httpOnly: true, sameSite: "lax", secure: process.env.NODE_ENV === "production", path: "/", maxAge: SESSION_MINUTES * 60,
  });
  redirect(PAGE);
}

/** Ends the session (also from the "use another number" link) and forgets it server-side. */
export async function signOut() {
  const jar = await cookies();
  const token = jar.get(SESSION_COOKIE)?.value;
  if (token) {
    await createAdminClient().from("lookup_codes")
      .update({ session_expires_at: new Date().toISOString() })
      .eq("session_hash", sha256Hex(token)).then(undefined, (e) => console.error("lookup signOut", e));
  }
  jar.delete(SESSION_COOKIE);
  redirect(PAGE);
}

const CANCEL_ERRORS = ["not_found", "not_cancellable", "started"] as const;

export async function cancelMyBooking(form: FormData) {
  const studio = await currentStudio();
  if (!studio) redirect(PAGE);
  const session = await readLookupSession(studio.id);
  const bookingId = z.uuid().safeParse(form.get("bookingId"));
  if (!session || !bookingId.success) redirect(PAGE);

  const admin = createAdminClient();
  const { error } = await admin.rpc("cancel_booking_by_client", {
    p_booking: bookingId.data, p_studio: studio.id, p_phone: session.phone,
  });
  if (error) {
    const known = CANCEL_ERRORS.find((k) => error.message.includes(k));
    if (!known) console.error("cancel_booking_by_client", error);
    if (known === "not_cancellable") {
      // A double tap: the first call already cancelled it. Same answer, no second email.
      const { data: b } = await admin.from("bookings").select("status")
        .eq("id", bookingId.data).eq("studio_id", studio.id).eq("guest_phone", session.phone).maybeSingle();
      if (b?.status === "cancelled_by_client") redirect(`${PAGE}?result=cancelled`);
    }
    redirect(`${PAGE}?result=${known ?? "failed"}`);
  }

  // The cancellation is saved: an email problem must not show the guest an error.
  try {
    const [{ data: refund }, mail] = await Promise.all([
      admin.from("refunds").select("amount_minor").eq("booking_id", bookingId.data).eq("reason", "client_cancel")
        .order("created_at", { ascending: false }).limit(1).maybeSingle(),
      bookingEmailContext(admin as unknown as SessionClient, studio, bookingId.data),
    ]);
    if (mail) {
      const data = { ...mail.data, refundMinor: refund?.amount_minor ?? 0 };
      const sends = [];
      if (mail.to) {
        sends.push(sendBookingEmail({
          studioId: studio.id, bookingId: bookingId.data, kind: "client_cancel_confirmed", to: mail.to,
          replyTo: mail.replyTo, fromName: mail.fromName, content: renderEmail("client_cancel_confirmed", data, mail.locale),
        }));
      }
      if (studio.contact_email) {
        sends.push(sendBookingEmail({
          studioId: studio.id, bookingId: bookingId.data, kind: "client_cancelled", to: studio.contact_email,
          replyTo: mail.to, fromName: mail.fromName,
          content: renderEmail("client_cancelled", { ...data, dashboardUrl: `${appUrl()}/d/${studio.slug}/remboursements` }, mail.locale),
        }));
      }
      await Promise.all(sends);
    }
  } catch (e) {
    console.error("client cancel email", e);
  }
  redirect(`${PAGE}?result=cancelled`);
}

export async function forgetMyData() {
  const studio = await currentStudio();
  if (!studio) redirect(PAGE);
  const session = await readLookupSession(studio.id);
  if (!session) redirect(PAGE);
  const { data, error } = await createAdminClient().rpc("forget_guest", { p_studio: studio.id, p_phone: session.phone });
  if (error) {
    console.error("forget_guest", error);
    redirect(`${PAGE}?result=failed`);
  }
  if (data !== "ok") redirect(`${PAGE}?result=${data === "has_upcoming" || data === "refund_open" ? data : "failed"}`);
  (await cookies()).delete(SESSION_COOKIE);
  redirect(`${PAGE}?result=forgotten`);
}

/** One action for the whole form, so a resend after a wrong code starts from a clean state. */
export async function lookupStep(prev: LookupState, form: FormData): Promise<LookupState> {
  return form.get("intent") === "check" ? checkCode(prev, form) : sendCode(prev, form);
}
