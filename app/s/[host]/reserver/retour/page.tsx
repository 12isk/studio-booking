import { Suspense } from "react";
import type { Metadata } from "next";
import { notFound } from "next/navigation";
import { connection } from "next/server";
import { z } from "zod";
import { decodeHostParam } from "@/lib/host";
import { getDictionary } from "@/lib/i18n";
import { getStudioByHost } from "@/lib/tenant";
import { createAdminClient } from "@/lib/supabase/admin";
import { stripeClient, stripeMode } from "@/lib/payments/stripe-client";
import { settleCheckout } from "@/lib/payments/settle";
import { returnView, type ReturnView } from "@/lib/checkout-return";
import { localDateOf, parseRange } from "@/lib/time";
import { clock, dayLabel, deadlineLabel } from "@/lib/format";
import { formatMoney, type Currency } from "@/lib/money";
import { SessionTicket } from "@/components/session-ticket";
import { RecDot } from "@/components/logo";
import { BookLink, LookupLink, pillCls, StudioHeader } from "@/components/studio-header";
import { TicketSkeleton } from "@/components/studio-skeletons";
import { AutoRefresh } from "./auto-refresh";

export const metadata: Metadata = { robots: { index: false }, referrer: "no-referrer" };

// Where the guest lands after Stripe, paid or not. The link can be shared: no phone, name or email here.
export default function ReturnPage({ params, searchParams }: PageProps<"/s/[host]/reserver/retour">) {
  return (
    <Suspense fallback={<TicketSkeleton />}>
      <Return params={params} searchParams={searchParams} />
    </Suspense>
  );
}

type Admin = ReturnType<typeof createAdminClient>;

async function loadBooking(admin: Admin, studioId: string, id: string) {
  const { data, error } = await admin.from("bookings")
    .select("id, reference, status, during, room_id, hold_expires_at, deposit_minor, total_minor, currency")
    .eq("id", id).eq("studio_id", studioId).maybeSingle();
  if (error) throw error;
  return data;
}

/** The booking's Checkout as Stripe sees it. Settles it when it's paid, so the guest never waits for the webhook.
 *  `trouble`: Stripe or the database didn't answer; the page keeps checking instead of guessing. */
async function checkCheckout(admin: Admin, studioId: string, bookingId: string):
  Promise<{ session: "open" | "complete" | "expired"; url: string | null; trouble: boolean }> {
  const none = { session: "expired" as const, url: null, trouble: false };
  try {
    const [{ data: payment, error }, { data: account, error: accountError }] = await Promise.all([
      admin.from("payments").select("provider_ref").eq("booking_id", bookingId).eq("provider", "stripe")
        .order("created_at", { ascending: false }).limit(1).maybeSingle(),
      admin.from("payment_accounts").select("stripe_account_id, stripe_livemode").eq("studio_id", studioId)
        .eq("provider", "stripe").maybeSingle(),
    ]);
    if (error || accountError) throw error ?? accountError;
    const mode = stripeMode();
    if (!payment || !account?.stripe_account_id || !mode || account.stripe_livemode !== (mode === "live")) return none;
    const session = await stripeClient().checkout.sessions.retrieve(payment.provider_ref, {}, { stripeAccount: account.stripe_account_id });
    if (session.payment_status === "paid") await settleCheckout(admin, session, account.stripe_account_id);
    // Stripe types its enums as open-ended, so narrow to the three we know.
    const status = session.status === "open" ? "open" : session.status === "complete" ? "complete" : "expired";
    return { session: status, url: session.url, trouble: false };
  } catch (e) {
    console.error(`checkout return ${bookingId}`, e);
    return { ...none, trouble: true };
  }
}

async function Return({ params, searchParams }: {
  params: Promise<{ host: string }>; searchParams: Promise<{ resa?: string | string[] }>;
}) {
  const host = decodeHostParam((await params).host);
  const studio = host ? await getStudioByHost(host) : null;
  const id = z.uuid().safeParse((await searchParams).resa);
  if (!studio || !id.success) notFound();
  await connection();

  const admin = createAdminClient();
  let booking = await loadBooking(admin, studio.id, id.data);
  if (!booking) notFound();
  let view: ReturnView;
  let payUrl: string | null = null;
  if (booking.status === "hold" || booking.status === "expired") {
    const checkout = await checkCheckout(admin, studio.id, booking.id);
    booking = (await loadBooking(admin, studio.id, id.data)) ?? booking; // settling may have changed it
    view = returnView({ status: booking.status, holdExpiresAt: booking.hold_expires_at, session: checkout.session }, new Date());
    if (checkout.trouble && view === "expired") view = "checking";
    payUrl = checkout.url;
  } else {
    view = returnView({ status: booking.status, holdExpiresAt: null, session: "complete" }, new Date());
  }
  const { data: room } = await admin.from("rooms").select("name").eq("id", booking.room_id).maybeSingle();

  const locale = studio.locale === "en" ? "en" : "fr";
  const dict = getDictionary(locale);
  const t = dict.checkoutReturn;
  const { start, end } = parseRange(booking.during);
  const money = (m: number) => formatMoney(m, booking.currency as Currency, locale);
  const deadline = booking.hold_expires_at ? deadlineLabel(new Date(booking.hold_expires_at), new Date(), studio.timezone, locale) : "";
  const copy = t[view];
  const body = copy.body.replace("{time}", deadline).replace("{amount}", money(booking.deposit_minor));
  const paid = view === "confirmed" || view === "requested";

  return (
    <div className="flex min-h-dvh flex-col bg-stone text-ink">
      <StudioHeader studio={studio} lookup={dict.lookup.link} />
      <main className="mx-auto w-full max-w-[640px] flex-1 px-5 pt-10 pb-16 md:pt-16">
        <div className="ticket-in">
          <SessionTicket
            label={view === "resume" ? <><RecDot />{copy.label}</> : copy.label}
            corner={booking.reference}
            room={room?.name ?? ""}
            sub={studio.name}
            date={dayLabel(localDateOf(start, studio.timezone), locale, "long")}
            time={`${clock(start, studio.timezone)}–${clock(end, studio.timezone)}`}
            amountLabel={paid ? t.depositPaid : dict.booking.deposit}
            amount={money(booking.deposit_minor)}
            side={<>{dict.booking.total}<p className="timecode mt-1 text-[14px] text-[#ededed]">{money(booking.total_minor)}</p></>}
          />
        </div>
        <section role="status" className="rise-in mt-8">
          <h1 className="text-[22px] font-normal tracking-[-0.02em]">{copy.title}</h1>
          <p className="mt-2 text-[14px] leading-relaxed text-ink-2">{body}</p>
        </section>
        {view === "checking" && <AutoRefresh />}
        {view === "resume" && payUrl && <a href={payUrl} className={`${pillCls} mt-6 h-12 w-full text-[14px]`}>{t.resumeCta}</a>}
        {(view === "expired" || view === "refunded") && <BookLink className="mt-6 h-12 w-full text-[14px]">{t.again}</BookLink>}
        {(paid || view === "closed") && <LookupLink className="mt-6 inline-flex h-12 w-full text-[14px]">{dict.booking.findBooking}</LookupLink>}
      </main>
    </div>
  );
}
