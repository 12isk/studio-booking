import type { CSSProperties } from "react";
import { StudioMotion } from "@/components/studio-motion";
import { Suspense } from "react";
import type { Metadata } from "next";
import { Check } from "lucide-react";
import Image from "next/image";
import Link from "next/link";
import { notFound } from "next/navigation";
import { connection } from "next/server";
import { decodeHostParam } from "@/lib/host";
import { getDictionary } from "@/lib/i18n";
import { loadBusy, loadCatalog, loadPaymentAccounts } from "@/lib/public-booking";
import { activeAccount, holdMinutesFor } from "@/lib/payments";
import { stripeMode } from "@/lib/payments/stripe-client";
import { durationChoices, sessionMinutes, slotsFor } from "@/lib/availability";
import { elapsedMinutes, localDateOf } from "@/lib/time";
import { addDays, clock, dayLabel, durationLabel, offeringPrice } from "@/lib/format";
import { formatMoney, type Currency } from "@/lib/money";
import { coverPublicUrl } from "@/lib/studio-page";
import { env } from "@/lib/env";
import { LookupLink, StudioHeader } from "@/components/studio-header";
import { ReserveSkeleton, SlotBones } from "@/components/studio-skeletons";
import { LinkWait } from "@/components/pending";
import { Loading } from "@/components/skeleton";
import { bookingOpen, type PublicStudio } from "@/lib/tenant";
import { DetailsForm } from "./details-form";

export async function generateMetadata({ params }: PageProps<"/s/[host]/reserver">): Promise<Metadata> {
  const host = decodeHostParam((await params).host);
  const cat = host ? await loadCatalog(host) : null;
  return { title: cat ? `${getDictionary(cat.studio.locale).booking.title} · ${cat.studio.name}` : "Studio" };
}

type Search = { offering?: string; room?: string; minutes?: string; date?: string; start?: string };

// Server-rendered steps driven by the URL: works without JavaScript and stays light on slow mobile networks.
export default function ReservePage({ params, searchParams }: PageProps<"/s/[host]/reserver">) {
  return (
    <Suspense fallback={<ReserveSkeleton />}>
      <Reserve params={params} searchParams={searchParams as Promise<Search>} />
    </Suspense>
  );
}

const ORDER = ["offering", "room", "minutes", "date", "start"] as const;

async function Reserve({ params, searchParams }: { params: Promise<{ host: string }>; searchParams: Promise<Search> }) {
  const host = decodeHostParam((await params).host);
  const cat = host ? await loadCatalog(host) : null;
  if (!cat) notFound();
  if (!bookingOpen(cat.studio)) return <Closed studio={cat.studio} />;
  const sp = await searchParams;
  await connection(); // availability depends on the current time: always render per request
  const { studio, rooms, offerings, addons, hours } = cat;
  const locale = studio.locale === "en" ? "en" : "fr";
  const t = getDictionary(locale).booking;
  const currency = studio.currency as Currency;

  // Build a link that keeps earlier choices and drops everything after the one being set.
  const href = (key: (typeof ORDER)[number], value: string | null) => {
    const q = new URLSearchParams();
    for (const k of ORDER) {
      if (k === key) { if (value) q.set(k, value); break; }
      const v = sp[k]; if (v) q.set(k, v);
    }
    const s = q.toString();
    return s ? `/reserver?${s}` : "/reserver";
  };

  const offering = offerings.find((o) => o.id === sp.offering) ?? null;
  const allowedRooms = offering?.roomId ? rooms.filter((r) => r.id === offering.roomId) : rooms;
  const room = allowedRooms.find((r) => r.id === sp.room) ?? (offering && allowedRooms.length === 1 ? allowedRooms[0] : null);
  const minutes = offering ? sessionMinutes(offering, offering.kind === "hourly" ? (sp.minutes ? Number(sp.minutes) : undefined) : undefined) : null;
  const minutesChosen = offering?.kind !== "hourly" || !!sp.minutes;

  const today = localDateOf(new Date(), studio.timezone);
  const days = Array.from({ length: Math.min(14, studio.horizon_days) }, (_, i) => addDays(today, i));
  const date = sp.date && days.includes(sp.date) ? sp.date : null;

  const ready = offering && room && minutes && minutesChosen && date;
  const slots = ready
    ? slotsFor({ date, roomId: room.id, minutes, rules: studio, hours, busy: await loadBusy(studio, room.id, date), now: new Date() })
    : [];
  const slot = slots.find((s) => s.start.toISOString() === sp.start) ?? null;
  const account = slot ? activeAccount(await loadPaymentAccounts(host!, studio.id), stripeMode()) : null;
  // What the guest is promised: the account's hold, never past the session start (same rule as holdExpiry).
  const holdMinutes = slot && account
    ? Math.min(holdMinutesFor(account, studio.hold_minutes), Math.floor((slot.start.getTime() - new Date().getTime()) / 60_000))
    : studio.hold_minutes;

  const recap = !slot; // once a slot is picked, the session ticket replaces the recap rows
  // A choice fills with the studio's colour as it is tapped, then its step folds into a recap row with a tick.
  const chip = "group inline-flex h-10 items-center rounded-lg border border-line-strong bg-surface px-3 text-[14px] text-ink transition-colors duration-150 ease-studio hover:border-brand-line active:border-transparent active:brand-fill";

  return (
    <div className="flex min-h-dvh flex-col bg-stone text-ink">
    <StudioMotion />
    <StudioHeader studio={studio} lookup={getDictionary(locale).lookup.link} />
    <main className="mx-auto w-full max-w-[640px] flex-1 px-5 pt-10 pb-16 md:pt-16">
      <h1 className="rise text-[32px] font-normal leading-[1.08] tracking-[-0.03em]">{t.title}</h1>
      {offering && recap && <div aria-hidden="true" className="mt-8 border-t border-line" />}

      <Step recap={recap} label={t.offering} done={!!offering} value={offering?.name} change={href("offering", null)} changeLabel={t.change}>
        <ul className="divide-y divide-line overflow-hidden rounded-xl border border-line bg-surface">
          {offerings.map((o, i) => (
            <li key={o.id} style={at(i)} className="rise-in">
              <Link href={href("offering", o.id)} className="flex min-h-14 items-center justify-between gap-4 px-4 py-3 transition-colors duration-150 ease-studio hover:bg-raised">
                <span className="text-[18px] tracking-[-0.02em]">{o.name}</span>
                <span className="timecode shrink-0 text-[14px] text-ink-2">{offeringPrice(o, currency, locale, t)}<LinkWait /></span>
              </Link>
            </li>
          ))}
        </ul>
      </Step>

      {offering && allowedRooms.length > 1 && (
        <Step recap={recap} label={t.room} done={!!room} value={room?.name} change={href("room", null)} changeLabel={t.change}>
          {/* Room cards: radius 16, padding 8, so the photo's radius is 16 - 8 = 8 (nested radius).
              Phones: photo left, text right, so two rooms fit on one screen. */}
          <ul className="grid grid-cols-1 gap-3 sm:grid-cols-2">
            {allowedRooms.map((r, i) => (
              <li key={r.id} style={at(i)} className="rise-in">
                <Link
                  href={href("room", r.id)}
                  className="flex h-full items-center gap-1 rounded-[16px] border border-line-strong bg-surface p-2 sm:flex-col sm:items-stretch sm:gap-0 transition-colors duration-150 ease-studio hover:border-brand-line active:border-brand-line focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-ink"
                >
                  {r.photo_path && (
                    <span className="relative block aspect-[4/3] w-28 shrink-0 overflow-hidden rounded-[8px] bg-stone-deep sm:w-auto">
                      <Image
                        src={coverPublicUrl(env.supabaseUrl, r.photo_path)} alt="" fill quality={70}
                        sizes="(min-width: 640px) 300px, 112px"
                        className="object-cover object-center"
                      />
                    </span>
                  )}
                  <span className="flex min-w-0 flex-col gap-1 px-2 py-2 sm:pt-3">
                    <span className="text-[18px] tracking-[-0.02em]">{r.name}</span>
                    {r.description && <span className="text-[14px] text-ink-2">{r.description}</span>}
                    <LinkWait />
                  </span>
                </Link>
              </li>
            ))}
          </ul>
        </Step>
      )}

      {offering && room && offering.kind === "hourly" && (
        <Step recap={recap} label={t.duration} done={minutesChosen && !!minutes} value={minutes ? durationLabel(minutes, t) : undefined} change={href("minutes", null)} changeLabel={t.change}>
          <div className="flex flex-wrap gap-2">
            {durationChoices(offering).map((m, i) => <Link key={m} href={href("minutes", String(m))} style={at(i)} className={`${chip} timecode rise-in`}>{durationLabel(m, t)}<LinkWait /></Link>)}
          </div>
        </Step>
      )}

      {offering && room && minutesChosen && minutes && (
        <Step recap={recap} label={t.day} done={!!date} value={date ? dayLabel(date, locale, "long") : undefined} change={href("date", null)} changeLabel={t.change}>
          <div className="-mx-5 flex gap-2 overflow-x-auto px-5 pb-1">
            {days.map((d, i) => (
              <Link key={d} href={href("date", d)} style={at(i)} className={`${chip} rise-in h-14 shrink-0 flex-col justify-center px-3 leading-tight`}>
                <span className="text-[12px] text-ink-3 group-active:text-brand-fg">{dayLabel(d, locale).split(" ")[0].replace(/\.$/, "")}</span>
                <span className="timecode text-[14px]">{d.slice(8)}</span>
                <LinkWait area="slots" />
              </Link>
            ))}
          </div>
          <div className="swap-slots mt-8">
            <Loading><p className="mb-3 text-[14px] text-ink-3">{t.time}</p><SlotBones grid="grid-cols-3 sm:grid-cols-4" /></Loading>
          </div>
        </Step>
      )}

      {ready && (
        <Step recap={recap} label={t.time} done={!!slot} value={slot ? `${clock(slot.start, studio.timezone)} – ${clock(slot.end, studio.timezone)}` : undefined} change={href("start", null)} changeLabel={t.change} mono>
          {slots.length ? (
            <div className="grid grid-cols-3 gap-2 sm:grid-cols-4">
              {slots.map((s, i) => (
                <Link key={s.start.toISOString()} href={href("start", s.start.toISOString())} style={at(i)} className={`${chip} timecode rise-in justify-center`}>
                  {clock(s.start, studio.timezone)}<LinkWait />
                </Link>
              ))}
            </div>
          ) : (
            <p className="text-[14px] text-ink-2">{t.noSlots}</p>
          )}
        </Step>
      )}

      {ready && slot && (() => {
        const real = elapsedMinutes(slot.start, slot.end);
        const per = (priceMinor: number) => Math.round((priceMinor * real) / 60);
        const changeLink = (key: (typeof ORDER)[number], text: string) => (
          <Link key={key} href={href(key, null)} className="underline-offset-4 hover:text-ink hover:underline">{text}<LinkWait /></Link>
        );
        return (
          <DetailsForm
            t={t}
            legal={getDictionary(locale).legal}
            locale={locale}
            holdMinutes={holdMinutes}
            timeZone={studio.timezone}
            ticket={{
              room: room.name,
              sub: `${offering.name} · ${studio.name}`,
              date: dayLabel(date, locale, "long"),
              time: `${clock(slot.start, studio.timezone)}–${clock(slot.end, studio.timezone)}`,
            }}
            pricing={{
              baseMinor: offering.kind === "hourly" ? per(offering.priceMinor) : offering.priceMinor,
              depositPercent: studio.deposit_percent,
              currency,
              addons: addons.map((a) => ({
                id: a.id, name: a.name,
                priceLabel: `${formatMoney(a.priceMinor, currency, locale)}${a.perHour ? ` ${t.perHour}` : ""}`,
                amountMinor: a.perHour ? per(a.priceMinor) : a.priceMinor,
              })),
            }}
            changeLinks={[changeLink("offering", t.offering), changeLink("date", t.day), changeLink("start", t.time)]}
            hidden={{ roomId: room.id, offeringId: offering.id, date, start: slot.start.toISOString(), minutes: offering.kind === "hourly" ? minutes : undefined }}
          />
        );
      })()}
    </main>
    </div>
  );
}

/** A suspended studio: no steps, how to reach the studio, and the way to an existing booking. */
function Closed({ studio }: { studio: PublicStudio }) {
  const dict = getDictionary(studio.locale === "en" ? "en" : "fr");
  const contact = "inline-flex min-h-11 items-center underline underline-offset-4 transition-colors duration-150 ease-studio hover:text-ink-2";
  return (
    <div className="flex min-h-dvh flex-col bg-stone text-ink">
      <StudioMotion />
      <StudioHeader studio={studio} />
      <main className="mx-auto w-full max-w-[640px] flex-1 px-5 pt-10 pb-16 md:pt-16">
        <h1 className="rise text-[32px] font-normal leading-[1.08] tracking-[-0.03em] [text-wrap:balance]">{dict.closed.title}</h1>
        {(studio.contact_phone || studio.contact_email) && (
          <div className="mt-6 text-[16px]">
            <p className="text-ink-2">{dict.closed.contact}</p>
            {studio.contact_phone && <p><a href={`tel:${studio.contact_phone}`} className={`timecode ${contact}`}>{studio.contact_phone}</a></p>}
            {studio.contact_email && <p><a href={`mailto:${studio.contact_email}`} className={`break-all ${contact}`}>{studio.contact_email}</a></p>}
          </div>
        )}
        <LookupLink className="mt-8 inline-flex h-12 px-6 text-[14px]">{dict.closed.myBookings}</LookupLink>
      </main>
    </div>
  );
}

const at = (i: number) => ({ "--i": i }) as CSSProperties;

function Step(props: { recap: boolean; label: string; done: boolean; value?: string; change: string; changeLabel: string; mono?: boolean; children: React.ReactNode }) {
  if (props.done) {
    if (!props.recap) return null;
    return (
      <div key={props.value} className="rise-in flex min-h-12 items-center gap-4 border-b border-line py-2 text-[14px]">
        <Check size={16} strokeWidth={2} aria-hidden="true" className="-mr-1.5 shrink-0 text-brand-line" />
        <span className="w-20 shrink-0 text-ink-3">{props.label}</span>
        <span className={`min-w-0 flex-1 truncate font-medium ${props.mono ? "timecode" : ""}`}>{props.value}</span>
        <Link href={props.change} className="text-ink-2 underline-offset-4 transition-colors duration-150 ease-studio hover:text-ink hover:underline">{props.changeLabel}<LinkWait /></Link>
      </div>
    );
  }
  return (
    // Keyed by step: when the next step opens, React mounts a new section and its entrance replays.
    <section key={props.label} className="swap mt-8">
      <h2 className="rise-in mb-3 text-[14px] text-ink-3">{props.label}</h2>
      {props.children}
    </section>
  );
}
