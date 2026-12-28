import type { CSSProperties } from "react";
import { Suspense } from "react";
import Link from "next/link";
import { notFound } from "next/navigation";
import { connection } from "next/server";
import { decodeHostParam } from "@/lib/host";
import { getDictionary } from "@/lib/i18n";
import { loadCatalog } from "@/lib/public-booking";
import { loadGuestBookings, readLookupSession, type GuestBooking } from "@/lib/lookup";
import { guestRefund, refundRuleLines, RefundRule } from "@/lib/guest-refund";
import { localDateOf } from "@/lib/time";
import { clock, dayLabel } from "@/lib/format";
import { formatMoney } from "@/lib/money";
import { BookLink, dangerPill, StudioHeader } from "@/components/studio-header";
import { SubmitButton } from "@/components/pending";
import { LookupSkeleton } from "@/components/studio-skeletons";
import { cancelMyBooking, forgetMyData, signOut } from "./actions";
import { LookupForm } from "./lookup-form";

type Search = { result?: string };

// Guests find their bookings with phone + emailed code; the session is an httpOnly cookie bound to this studio.
export default function MyBookingsPage({ params, searchParams }: PageProps<"/s/[host]/mes-reservations">) {
  return (
    <Suspense fallback={<LookupSkeleton />}>
      <MyBookings params={params} searchParams={searchParams as Promise<Search>} />
    </Suspense>
  );
}

const GOOD = new Set(["cancelled", "forgotten"]);
const textLink = "text-[14px] text-ink-2 underline-offset-4 transition-colors duration-150 ease-studio hover:text-ink hover:underline";
const at = (i: number) => ({ "--i": Math.min(i, 14) }) as CSSProperties;

async function MyBookings({ params, searchParams }: { params: Promise<{ host: string }>; searchParams: Promise<Search> }) {
  const host = decodeHostParam((await params).host);
  const cat = host ? await loadCatalog(host) : null;
  if (!cat) notFound();
  await connection(); // the list depends on the cookie and the current time: always render per request
  const { studio } = cat;
  const locale = studio.locale === "en" ? "en" : "fr";
  const dict = getDictionary(locale);
  const t = dict.lookup;
  const result = (await searchParams).result;
  const resultText = result && result in t.results ? t.results[result as keyof typeof t.results] : null;

  const session = await readLookupSession(studio.id);
  const now = new Date();
  const bookings = session ? await loadGuestBookings(studio.id, session.phone, now) : [];
  const rule = RefundRule.safeParse(studio.refund_rule);

  return (
    <div className="flex min-h-dvh flex-col bg-stone text-ink">
      <StudioHeader studio={studio} book={dict.studio.book} />
      <main className="mx-auto w-full max-w-[640px] flex-1 px-5 pt-10 pb-16 md:pt-16">
        <h1 className="rise text-[32px] font-normal leading-[1.08] tracking-[-0.03em]">{t.title}</h1>
        {resultText && (
          <p role="status" className={`rise-in mt-6 rounded-xl border px-4 py-3 text-[14px] ${GOOD.has(result!) ? "border-line bg-surface text-ink" : "border-rec/30 bg-surface text-rec-ink"}`}>
            {resultText}
          </p>
        )}

        {!session ? <LookupForm t={t} /> : (
          <>
            <div className="rise-in mt-8 flex flex-wrap items-baseline justify-between gap-3" style={at(1)}>
              <p className="text-[14px] text-ink-2">{t.signedInAs.replace("{phone}", "")}<span className="timecode text-ink">{session.phone}</span></p>
              <form action={signOut}><SubmitButton className={textLink}>{t.signOut}</SubmitButton></form>
            </div>

            {bookings.length === 0 ? (
              <div className="rise-in mt-6 rounded-2xl border border-line bg-surface p-6" style={at(2)}>
                <p className="text-[14px] text-ink-2">{t.empty}</p>
                <BookLink className="mt-4 h-11 px-5 text-[14px]">{t.book}</BookLink>
              </div>
            ) : (
              <ul className="mt-6 space-y-3">
                {bookings.map((b, i) => (
                  <BookingItem key={b.id} b={b} i={i + 2} now={now} t={t} locale={locale} timeZone={studio.timezone} studioRule={studio.refund_rule} />
                ))}
              </ul>
            )}

            {rule.success && (
              <section className="rise-in mt-10" style={at(bookings.length + 3)}>
                <h2 className="text-[14px] text-ink-3">{t.ruleTitle}</h2>
                <ul className="mt-2 space-y-1 text-[14px] text-ink-2">
                  {refundRuleLines(rule.data, locale).map((l) => <li key={l}>{l}</li>)}
                  {studio.booking_mode === "request" && <li>{t.requestNote}</li>}
                </ul>
              </section>
            )}

            <section className="rise-in mt-10 border-t border-line pt-6" style={at(bookings.length + 4)}>
              <h2 className="text-[14px] text-ink-3">{t.dataTitle}</h2>
              <details className="group mt-2">
                <summary className={`${textLink} cursor-pointer list-none`}>{t.forget}</summary>
                <p className="mt-3 text-[14px] text-ink-2">{t.forgetBody}</p>
                <form action={forgetMyData} className="mt-4">
                  <SubmitButton className={dangerPill}>
                    {t.forgetConfirm}
                  </SubmitButton>
                </form>
              </details>
            </section>
          </>
        )}
        <p className="mt-6"><Link href="/confidentialite" className={`inline-flex min-h-11 items-center ${textLink}`}>{dict.legal.privacy}</Link></p>
      </main>
    </div>
  );
}

function BookingItem({ b, i, now, t, locale, timeZone, studioRule }: {
  b: GuestBooking; i: number; now: Date; t: ReturnType<typeof getDictionary>["lookup"]; locale: "fr" | "en";
  timeZone: string; studioRule: unknown;
}) {
  const money = (m: number) => formatMoney(m, b.currency, locale);
  const cancellable = (b.status === "pending_approval" || b.status === "confirmed") && b.start.getTime() > now.getTime();
  const refund = guestRefund({ status: b.status, start: b.start, now, paidMinor: b.paidMinor, snapshot: b.refundRuleSnapshot, studioRule });
  const closed = !["hold", "pending_approval", "confirmed"].includes(b.status);
  const status = t.statuses[b.status as keyof typeof t.statuses] ?? b.status;

  return (
    <li className="rise-in rounded-2xl border border-line bg-surface p-5" style={at(i)}>
      <div className="flex items-start justify-between gap-4">
        <div className="min-w-0">
          <p className="text-[18px] tracking-[-0.01em]">
            <span className="first-letter:uppercase">{dayLabel(localDateOf(b.start, timeZone), locale, "long")}</span>{" "}
            <span className="timecode">{clock(b.start, timeZone)}–{clock(b.end, timeZone)}</span>
          </p>
          <p className="mt-1 text-[14px] text-ink-2">{[b.room, b.service].filter(Boolean).join(" · ")}</p>
        </div>
        <span className="timecode shrink-0 text-[12px] text-ink-3">{b.reference}</span>
      </div>
      <p className={`mt-3 text-[14px] ${closed ? "text-ink-3" : "text-ink"}`}>{status}</p>
      <dl className="mt-3 grid grid-cols-2 gap-2 text-[14px]">
        <div><dt className="text-ink-3">{t.total}</dt><dd className="timecode">{money(b.totalMinor)}</dd></div>
        <div><dt className="text-ink-3">{t.depositPaid}</dt><dd className="timecode">{b.paidMinor > 0 ? money(b.paidMinor) : t.noDeposit}</dd></div>
      </dl>
      {cancellable && (
        <details className="mt-4 border-t border-line pt-4">
          <summary className={`${textLink} cursor-pointer list-none`}>{t.cancel}</summary>
          <p className="mt-3 text-[14px] text-ink-2">
            {b.paidMinor === 0
              ? t.refundNothingPaid
              : refund.amountMinor > 0
                ? t.refundPreview.replace("{amount}", money(refund.amountMinor)).replace("{percent}", String(refund.percent))
                : t.refundNone.replace("{paid}", money(b.paidMinor))}
          </p>
          <form action={cancelMyBooking} className="mt-4">
            <input type="hidden" name="bookingId" value={b.id} />
            <SubmitButton className={dangerPill}>{t.cancelConfirm}</SubmitButton>
          </form>
        </details>
      )}
    </li>
  );
}
