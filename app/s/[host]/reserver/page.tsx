import { Suspense } from "react";
import type { Metadata } from "next";
import Link from "next/link";
import { notFound } from "next/navigation";
import { connection } from "next/server";
import { decodeHostParam } from "@/lib/host";
import { getDictionary } from "@/lib/i18n";
import { loadBusy, loadCatalog } from "@/lib/public-booking";
import { durationChoices, sessionMinutes, slotsFor } from "@/lib/availability";
import { elapsedMinutes, localDateOf } from "@/lib/time";
import { addDays, clock, dayLabel, durationLabel, offeringPrice } from "@/lib/format";
import { formatMoney, type Currency } from "@/lib/money";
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
    <Suspense fallback={null}>
      <Reserve params={params} searchParams={searchParams as Promise<Search>} />
    </Suspense>
  );
}

const ORDER = ["offering", "room", "minutes", "date", "start"] as const;

async function Reserve({ params, searchParams }: { params: Promise<{ host: string }>; searchParams: Promise<Search> }) {
  const host = decodeHostParam((await params).host);
  const cat = host ? await loadCatalog(host) : null;
  if (!cat) notFound();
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

  const recap = !slot; // once a slot is picked, the session ticket replaces the recap rows
  const chip = (active: boolean) =>
    `inline-flex h-10 items-center rounded-lg border px-3 text-[14px] transition-colors duration-150 ease-studio ${
      active ? "border-ink bg-ink text-white" : "border-line-strong bg-surface text-ink hover:bg-raised"
    }`;

  return (
    <main className="mx-auto w-full max-w-[640px] px-5 pt-8 pb-16 md:pt-12">
      <Link href="/" className="text-[14px] text-ink-2 hover:text-ink">{studio.name}</Link>
      <h1 className="mt-4 text-[32px] font-medium leading-tight tracking-[-0.02em]">{t.title}</h1>
      {offering && recap && <div aria-hidden="true" className="mt-8 border-t border-line" />}

      <Step recap={recap} label={t.offering} done={!!offering} value={offering?.name} change={href("offering", null)} changeLabel={t.change}>
        <ul className="divide-y divide-line rounded-xl border border-line">
          {offerings.map((o) => (
            <li key={o.id}>
              <Link href={href("offering", o.id)} className="flex min-h-14 items-center justify-between gap-4 px-4 py-3 transition-colors duration-150 ease-studio hover:bg-raised">
                <span className="text-[15px] font-medium">{o.name}</span>
                <span className="timecode text-[13px] text-ink-2">{offeringPrice(o, currency, locale, t)}</span>
              </Link>
            </li>
          ))}
        </ul>
      </Step>

      {offering && allowedRooms.length > 1 && (
        <Step recap={recap} label={t.room} done={!!room} value={room?.name} change={href("room", null)} changeLabel={t.change}>
          <div className="flex flex-wrap gap-2">
            {allowedRooms.map((r) => <Link key={r.id} href={href("room", r.id)} className={chip(false)}>{r.name}</Link>)}
          </div>
        </Step>
      )}

      {offering && room && offering.kind === "hourly" && (
        <Step recap={recap} label={t.duration} done={minutesChosen && !!minutes} value={minutes ? durationLabel(minutes, t) : undefined} change={href("minutes", null)} changeLabel={t.change}>
          <div className="flex flex-wrap gap-2">
            {durationChoices(offering).map((m) => <Link key={m} href={href("minutes", String(m))} className={`${chip(false)} timecode`}>{durationLabel(m, t)}</Link>)}
          </div>
        </Step>
      )}

      {offering && room && minutesChosen && minutes && (
        <Step recap={recap} label={t.day} done={!!date} value={date ? dayLabel(date, locale, "long") : undefined} change={href("date", null)} changeLabel={t.change}>
          <div className="-mx-5 flex gap-2 overflow-x-auto px-5 pb-1">
            {days.map((d) => (
              <Link key={d} href={href("date", d)} className={`${chip(false)} h-14 shrink-0 flex-col justify-center px-3 leading-tight`}>
                <span className="text-[12px] text-ink-3">{dayLabel(d, locale).split(" ")[0]}</span>
                <span className="timecode text-[15px]">{d.slice(8)}</span>
              </Link>
            ))}
          </div>
        </Step>
      )}

      {ready && (
        <Step recap={recap} label={t.time} done={!!slot} value={slot ? `${clock(slot.start, studio.timezone)} – ${clock(slot.end, studio.timezone)}` : undefined} change={href("start", null)} changeLabel={t.change} mono>
          {slots.length ? (
            <div className="grid grid-cols-3 gap-2 sm:grid-cols-4">
              {slots.map((s) => (
                <Link key={s.start.toISOString()} href={href("start", s.start.toISOString())} className={`${chip(false)} timecode justify-center`}>
                  {clock(s.start, studio.timezone)}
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
          <Link key={key} href={href(key, null)} className="underline-offset-4 hover:text-ink hover:underline">{text}</Link>
        );
        return (
          <DetailsForm
            t={t}
            locale={locale}
            holdMinutes={studio.hold_minutes}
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
  );
}

function Step(props: { recap: boolean; label: string; done: boolean; value?: string; change: string; changeLabel: string; mono?: boolean; children: React.ReactNode }) {
  if (props.done) {
    if (!props.recap) return null;
    return (
      <div className="flex min-h-12 items-center gap-4 border-b border-line py-2 text-[15px]">
        <span className="w-24 shrink-0 text-[13px] text-ink-3">{props.label}</span>
        <span className={`min-w-0 flex-1 truncate font-medium ${props.mono ? "timecode" : ""}`}>{props.value}</span>
        <Link href={props.change} className="text-[13px] text-ink-2 underline-offset-4 hover:text-ink hover:underline">{props.changeLabel}</Link>
      </div>
    );
  }
  return (
    <section className="mt-8">
      <h2 className="mb-3 text-[13px] text-ink-3">{props.label}</h2>
      {props.children}
    </section>
  );
}
