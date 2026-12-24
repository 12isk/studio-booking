"use server";
import { bookingOpen } from "@/lib/tenant";
import { requestStudioHost, requestStudioOrigin } from "@/lib/request-host";
import { HoldInput, holdLimitReached, isSlotTaken, isStudioClosed, planHold, recentHoldsFilter, type HoldError } from "@/lib/booking";
import { loadBusy, loadCatalog, loadPaymentAccounts } from "@/lib/public-booking";
import { activeAccount, holdMinutesFor, providerFor } from "@/lib/payments";
import { stripeMode } from "@/lib/payments/stripe-client";
import type { DepositStart } from "@/lib/payments/types";
import { createAdminClient } from "@/lib/supabase/admin";
import type { Currency } from "@/lib/money";
import { renderEmail, type BookingEmailData } from "@/lib/email/templates";
import { sessionLabels, studioLogoUrl } from "@/lib/booking-email";
import { sendBookingEmail } from "@/lib/email/send";
import { deadlineLabel } from "@/lib/format";
import { appUrl } from "@/lib/env";
import { getDictionary } from "@/lib/i18n";

/** What the guest typed, sent back with a refusal: a form sent before the JavaScript is ready reloads the page. */
type Typed = { name: string; phone: string; email: string; note: string; addonIds: string[] };
export type HoldState =
  | { status: "idle" }
  | { status: "error"; error: HoldError; typed: Typed }
  | {
      status: "held"; reference: string; start: string; end: string; expiresAt: string;
      totalMinor: number; depositMinor: number; currency: Currency; deposit: DepositStart; returnPath: string; emailed: boolean;
    };

type Refused = { status: "error"; error: HoldError };

export async function createHold(_: HoldState, form: FormData): Promise<HoldState> {
  const result = await hold(form);
  if (result.status !== "error") return result;
  const text = (v: FormDataEntryValue | null) => (typeof v === "string" ? v : "");
  return {
    ...result,
    typed: {
      name: text(form.get("name")), phone: text(form.get("phone")), email: text(form.get("email")), note: text(form.get("note")),
      addonIds: form.getAll("addonIds").map(text),
    },
  };
}

async function hold(form: FormData): Promise<Refused | Extract<HoldState, { status: "held" }>> {
  const parsed = HoldInput.safeParse({
    roomId: form.get("roomId"), offeringId: form.get("offeringId"), date: form.get("date"), start: form.get("start"),
    minutes: form.get("minutes") || undefined, addonIds: form.getAll("addonIds"),
    name: form.get("name"), phone: form.get("phone"), email: form.get("email"), note: form.get("note") || undefined,
  });
  if (!parsed.success) return { status: "error", error: "invalid" };

  // The studio comes from the host the guest is on, never from the form.
  const host = await requestStudioHost();
  const cat = await loadCatalog(host);
  if (!cat) return { status: "error", error: "unavailable" };
  if (!bookingOpen(cat.studio)) return { status: "error", error: "closed" };

  // No usable payment account (or only the demo placeholder): take no hold at all.
  const account = activeAccount(await loadPaymentAccounts(host, cat.studio.id), stripeMode());
  if (!account) return { status: "error", error: "unavailable" };

  const busy = await loadBusy(cat.studio, parsed.data.roomId, parsed.data.date);
  const result = planHold(parsed.data, {
    studio: { ...cat.studio, currency: cat.studio.currency as Currency },
    roomIds: cat.rooms.map((r) => r.id), offerings: cat.offerings, addons: cat.addons, hours: cat.hours, busy, now: new Date(),
    holdMinutes: holdMinutesFor(account, cat.studio.hold_minutes),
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
    .or(recentHoldsFilter(new Date()));
  if (recentError) { console.error("createHold limit check", recentError); return { status: "error", error: "unavailable" }; }
  if (holdLimitReached(recent ?? [], new Date())) return { status: "error", error: "limit" };

  const { data: booking, error } = await admin.from("bookings").insert(row).select("id, reference").single();
  if (isSlotTaken(error)) return { status: "error", error: "slot_taken" };
  if (isStudioClosed(error)) return { status: "error", error: "closed" };
  if (error || !booking) {
    console.error("createHold insert failed", error);
    return { status: "error", error: "unavailable" };
  }

  // The payment row is what staff (manual) or a webhook (online) later mark as paid.
  const studio = cat.studio;
  const locale = studio.locale === "en" ? "en" : "fr";
  const room = cat.rooms.find((r) => r.id === row.room_id)?.name ?? "";
  const when = sessionLabels(result.plan.start, result.plan.end, studio.timezone, locale);
  const returnPath = `/reserver/retour?resa=${booking.id}`;
  let deposit: DepositStart;
  try {
    deposit = await providerFor(account.provider).createDeposit(account, {
      bookingId: booking.id, reference: booking.reference, amountMinor: row.deposit_minor, currency: row.currency,
      guest: { name: row.guest_name, phone: row.guest_phone, email: row.guest_email },
      returnUrl: (await requestStudioOrigin()) + returnPath,
      label: `${getDictionary(locale).booking.deposit} · ${room} · ${when.dateLabel}, ${when.timeLabel}`, locale,
    });
    const { error: payError } = await admin.from("payments").insert({
      studio_id: row.studio_id, booking_id: booking.id, provider: account.provider, amount_minor: row.deposit_minor,
      currency: row.currency, provider_ref: deposit.providerRef,
    });
    if (payError) throw payError;
  } catch (e) {
    console.error("createHold deposit failed", e);
    await admin.from("bookings").update({ status: "expired" }).eq("id", booking.id);
    return { status: "error", error: "unavailable" };
  }

  // Guest gets the instructions, the studio gets a heads-up. The hold is already saved: nothing here may fail it.
  let emailed = false;
  try {
    const data: BookingEmailData = {
      studioName: studio.name, reference: booking.reference,
      room, ...when, logoUrl: studioLogoUrl(studio.logo_path), canReply: Boolean(studio.contact_email), address: studio.address,
      depositMinor: row.deposit_minor, totalMinor: row.total_minor, currency: row.currency,
      guestName: row.guest_name, guestPhone: row.guest_phone,
      instructions: deposit.kind === "instructions" ? deposit.instructions : undefined,
      deadlineLabel: deadlineLabel(new Date(row.hold_expires_at), new Date(), studio.timezone, locale),
      dashboardUrl: `${appUrl()}/d/${studio.slug}/acomptes`,
    };
    const base = { studioId: studio.id, bookingId: booking.id, fromName: studio.name };
    const sends: Promise<unknown>[] = [];
    if (deposit.kind === "instructions") {
      sends.push(sendBookingEmail({ ...base, kind: "deposit_instructions", to: row.guest_email, replyTo: studio.contact_email,
        content: renderEmail("deposit_instructions", data, locale) }));
    }
    if (deposit.kind === "instructions" && studio.contact_email) {
      sends.push(sendBookingEmail({ ...base, kind: "deposit_pending", to: studio.contact_email, replyTo: row.guest_email,
        content: renderEmail("deposit_pending", data, locale) }));
    }
    const [guestMail] = await Promise.allSettled(sends);
    emailed = guestMail?.status === "fulfilled" && guestMail.value === "sent";
  } catch (e) {
    console.error("createHold emails", e);
  }

  return {
    status: "held", reference: booking.reference, start: result.plan.start.toISOString(), end: result.plan.end.toISOString(),
    expiresAt: row.hold_expires_at, totalMinor: result.plan.quote.totalMinor, depositMinor: result.plan.quote.depositMinor,
    currency: result.plan.quote.currency, deposit, returnPath, emailed,
  };
}
