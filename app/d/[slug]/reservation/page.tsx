import { Suspense } from "react";
import Link from "next/link";
import { connection } from "next/server";
import { Check } from "lucide-react";
import { PageHeader } from "@/components/app-shell";
import { inputCls, primaryBtn } from "@/components/form-bits";
import { LinkWait } from "@/components/pending";
import { Loading, RowBones } from "@/components/skeleton";
import { SlotBones } from "@/components/studio-skeletons";
import { getStudioContext } from "@/lib/dashboard";
import { loadManualCatalog, loadStaffBusy } from "@/lib/manual-booking";
import { durationChoices, sessionMinutes, slotsFor } from "@/lib/availability";
import { localSpanChecked, manualPrice, staffDays, type SpanError } from "@/lib/manual";
import { elapsedMinutes, localDateOf } from "@/lib/time";
import { clock, dayLabel, durationLabel, offeringPrice } from "@/lib/format";
import { currencyLabel, formatMoney, type Currency } from "@/lib/money";
import { fr } from "@/lib/i18n/fr";
import { ManualBookingForm } from "../forms";

const t = fr.cal;
const b = fr.booking;

type Search = { saved?: string; offering?: string; room?: string; minutes?: string; date?: string; start?: string; custom?: string; from?: string; to?: string };

export default function NewBookingPage({ params, searchParams }: PageProps<"/d/[slug]/reservation">) {
  return (
    <>
      <PageHeader title={t.newBooking} />
      <main className="px-6 py-8 md:px-8">
        <p className="mb-6 max-w-[640px] text-[14px] text-ink-2">{t.manualHint}</p>
        <Suspense fallback={<Loading><div className="max-w-[640px]"><Stepper step={1} /><p className="mt-8 mb-3 text-[13px] text-ink-3">{t.stepService}</p><RowBones rows={4} sub={false} row="min-h-12 px-4 py-2.5" end="w-24" /></div></Loading>}><Flow params={params} searchParams={searchParams as Promise<Search>} /></Suspense>
      </main>
    </>
  );
}

// Three steps, each a URL state (works without JavaScript, like /reserver):
// 1 service (+ room, + duration for hourly) · 2 day and time (free slot or custom) · 3 client and price.
const ORDER = ["offering", "room", "minutes", "date", "start"] as const;
const HM = /^([01]\d|2[0-3]):[0-5]\d$/;
const DATE = /^\d{4}-\d{2}-\d{2}$/;
const DAYS = 21;

async function Flow({ params, searchParams }: { params: Promise<{ slug: string }>; searchParams: Promise<Search> }) {
  const { slug } = await params;
  const sp = await searchParams;
  await connection(); // free slots depend on the current time
  const ctx = await getStudioContext(slug);
  const { studio } = ctx;
  const currency = studio.currency as Currency;
  const cat = await loadManualCatalog(studio.id);
  const base = `/d/${slug}/reservation`;

  if (sp.saved && /^[A-Z0-9-]{4,16}$/.test(sp.saved)) {
    const day = sp.date && DATE.test(sp.date) ? sp.date : null;
    return (
      <div role="status" className="max-w-[640px] rounded-xl border border-line bg-surface p-5">
        <p className="flex items-center gap-2 text-[14px]"><Check size={16} strokeWidth={1.5} className="text-ink-2" />{t.saved} <span className="timecode font-medium">{sp.saved}</span></p>
        <div className="mt-4 flex gap-4 text-[14px]">
          <Link href={day ? `/d/${slug}?date=${day}` : `/d/${slug}`} className="text-ink underline underline-offset-4">{t.viewDay}</Link>
          <Link href={base} className="text-ink-2 underline-offset-4 hover:text-ink hover:underline">{t.newAnother}</Link>
        </div>
      </div>
    );
  }

  // A link that keeps earlier choices and drops everything after the one being set (custom time included).
  const href = (key: (typeof ORDER)[number], value: string | null, extra: Record<string, string> = {}) => {
    const q = new URLSearchParams();
    for (const k of ORDER) {
      if (k === key) { if (value) q.set(k, value); break; }
      const v = sp[k]; if (v) q.set(k, v);
    }
    for (const [k, v] of Object.entries(extra)) q.set(k, v);
    const s = q.toString();
    return s ? `${base}?${s}` : base;
  };

  if (cat.offerings.length === 0 || cat.rooms.length === 0) {
    return <Link href={`/d/${slug}/tarifs`} className="text-[14px] text-ink underline underline-offset-4">{t.noServices}</Link>;
  }

  // Step 1: service, room, duration
  const offering = cat.offerings.find((o) => o.id === sp.offering) ?? null;
  const allowedRooms = offering?.roomId ? cat.rooms.filter((r) => r.id === offering.roomId) : cat.rooms;
  const room = allowedRooms.find((r) => r.id === sp.room) ?? (offering && allowedRooms.length === 1 ? allowedRooms[0] : null);
  const minutes = offering ? sessionMinutes(offering, offering.kind === "hourly" && sp.minutes ? Number(sp.minutes) : undefined) : null;
  const minutesChosen = offering?.kind !== "hourly" || !!sp.minutes;
  const serviceDone = !!(offering && room && minutes && minutesChosen);

  // Step 2: day, then a free slot or a custom span
  const today = localDateOf(new Date(), studio.timezone);
  const days = staffDays(today, DAYS);
  const date = sp.date && DATE.test(sp.date) ? sp.date : null;
  const isCustom = sp.custom === "1";
  const slots = serviceDone && date && !isCustom
    ? slotsFor({
        date, roomId: room!.id, minutes: minutes!,
        // Staff may book right now and far ahead; the studio's lead time and horizon are for guests.
        rules: { timezone: studio.timezone, slot_step_minutes: cat.rules.stepMinutes, buffer_minutes: cat.rules.bufferMinutes, lead_time_minutes: 0, horizon_days: 400 },
        hours: cat.hours, busy: await loadStaffBusy(studio.id, room!.id, date, studio.timezone), now: new Date(),
      })
    : [];
  let span: { start: Date; end: Date } | null = null;
  let spanError: SpanError | null = null;
  if (serviceDone && date) {
    if (isCustom && sp.from && sp.to && HM.test(sp.from) && HM.test(sp.to)) {
      const r = localSpanChecked(date, sp.from, sp.to, studio.timezone);
      if ("error" in r) spanError = r.error; else span = r;
    } else if (!isCustom) {
      span = slots.find((s) => s.start.toISOString() === sp.start) ?? null;
    }
  }
  const step = !serviceDone ? 1 : !span ? 2 : 3;

  const chip = (active: boolean) =>
    `inline-flex h-10 items-center rounded-lg border px-3 text-[14px] transition-colors duration-150 ease-studio ${
      active ? "border-transparent brand-fill" : "border-line-strong bg-surface text-ink hover:bg-raised"
    }`;
  const keep = (keys: (keyof Search)[]) => keys.map((k) => sp[k] ? <input key={k} type="hidden" name={k} value={sp[k]} /> : null);

  return (
    <div className="max-w-[640px]">
      <Stepper step={step} />

      {/* 1 · Service */}
      {serviceDone ? (
        <Recap label={t.stepService} value={[offering!.name, room!.name, durationLabel(minutes!, b)].join(" · ")} change={href("offering", null)} />
      ) : (
        <Section label={t.stepService}>
          <ul className="divide-y divide-line rounded-xl border border-line">
            {cat.offerings.map((o) => (
              <li key={o.id}>
                <Link href={href("offering", o.id)} aria-current={o.id === offering?.id ? "true" : undefined}
                  className={`flex min-h-12 items-center justify-between gap-4 px-4 py-2.5 transition-colors duration-150 ease-studio hover:bg-raised ${o.id === offering?.id ? "bg-raised" : ""}`}>
                  <span className="flex items-center gap-2 text-[14px] font-medium">
                    {o.id === offering?.id && <Check size={16} strokeWidth={1.5} className="text-ink-2" />}{o.name}
                  </span>
                  <span className="timecode text-[13px] text-ink-2">{offeringPrice(o, currency, "fr", b)}<LinkWait /></span>
                </Link>
              </li>
            ))}
          </ul>
          {offering && allowedRooms.length > 1 && (
            <Sub label={t.room}>
              {allowedRooms.map((r) => <Link key={r.id} href={href("room", r.id)} aria-current={r.id === room?.id ? "true" : undefined} className={chip(r.id === room?.id)}>{r.name}<LinkWait /></Link>)}
            </Sub>
          )}
          {offering && room && offering.kind === "hourly" && (
            <Sub label={b.duration}>
              {durationChoices(offering).map((m) => <Link key={m} href={href("minutes", String(m))} className={`${chip(false)} timecode`}>{durationLabel(m, b)}<LinkWait /></Link>)}
            </Sub>
          )}
        </Section>
      )}

      {/* 2 · Day and time */}
      {serviceDone && (span ? (
        <Recap label={t.stepWhen} mono value={`${dayLabel(date!, "fr", "long")} · ${clock(span.start, studio.timezone)}–${clock(span.end, studio.timezone)}`} change={href("date", date, {})} />
      ) : (
        <Section label={t.stepWhen} className="swap">
          <div className="-mx-1 flex gap-2 overflow-x-auto px-1 pb-1">
            {days.map((d) => (
              <Link key={d} href={href("date", d)} aria-current={d === date ? "date" : undefined}
                className={`${chip(d === date)} h-14 shrink-0 flex-col justify-center px-3 leading-tight`}>
                <span className={`text-[12px] ${d === date ? "text-brand-fg" : "text-ink-3"}`}>{dayLabel(d, "fr").split(" ")[0]}</span>
                <span className="timecode text-[15px]">{d.slice(8)}</span>
                <LinkWait area="slots" />
              </Link>
            ))}
          </div>
          <form action={base} className="mt-3 flex items-center gap-2">
            {keep(["offering", "room", "minutes"])}
            <label className="whitespace-nowrap text-[13px] text-ink-3" htmlFor="other-date">{t.otherDate}</label>
            <input id="other-date" name="date" type="date" defaultValue={date && !days.includes(date) ? date : ""} required className={`${inputCls} timecode w-auto`} />
            <button className={`${chip(false)} h-10`}>{t.show}</button>
          </form>

          {date && (
            <div className="swap-live mt-6">
              <div className="mb-3 flex items-center justify-between">
                <h3 className="text-[13px] text-ink-3">{isCustom ? t.customTime : `${t.slots} · ${dayLabel(date, "fr", "long")}`}</h3>
                <Link href={isCustom ? href("date", date) : href("date", date, { custom: "1" })} className="text-[13px] text-ink-2 underline-offset-4 hover:text-ink hover:underline">
                  {isCustom ? t.slots : t.customTime}<LinkWait />
                </Link>
              </div>
              {isCustom ? (
                <form action={base} className="flex flex-wrap items-end gap-3">
                  {keep(["offering", "room", "minutes", "date"])}
                  <input type="hidden" name="custom" value="1" />
                  <label className="block"><span className="mb-1.5 block text-[13px] font-medium text-ink-2">{t.start}</span>
                    <input name="from" type="time" step={900} required defaultValue={sp.from ?? "14:00"} className={`${inputCls} timecode w-32`} /></label>
                  <label className="block"><span className="mb-1.5 block text-[13px] font-medium text-ink-2">{t.end}</span>
                    <input name="to" type="time" step={900} required defaultValue={sp.to ?? "18:00"} className={`${inputCls} timecode w-32`} /></label>
                  <button className={primaryBtn}>{t.show}</button>
                  <p className="w-full text-[13px] text-ink-3">{t.customHint}</p>
                  {spanError && <p role="alert" className="w-full text-[13px] text-rec-ink">{t[spanError]}</p>}
                </form>
              ) : slots.length ? (
                <div className="grid grid-cols-4 gap-2 sm:grid-cols-6">
                  {slots.map((s) => (
                    <Link key={s.start.toISOString()} href={href("start", s.start.toISOString())} className={`${chip(false)} timecode justify-center`}>
                      {clock(s.start, studio.timezone)}<LinkWait />
                    </Link>
                  ))}
                </div>
              ) : (
                <p className="text-[14px] text-ink-2">{b.noSlots} <Link href={href("date", date, { custom: "1" })} className="text-ink underline underline-offset-4">{t.customTime}</Link></p>
              )}
            </div>
          )}
          <div className="swap-slots mt-6">
            <Loading><p className="mb-3 text-[13px] text-ink-3">{t.slots}</p><SlotBones grid="grid-cols-4 sm:grid-cols-6" /></Loading>
          </div>
        </Section>
      ))}

      {/* 3 · Client and price */}
      {serviceDone && span && (() => {
        const real = elapsedMinutes(span.start, span.end);
        const computed = manualPrice(offering!, [], real);
        return (
          <Section label={t.stepClient}>
            <ManualBookingForm
              slug={slug}
              currency={currency}
              currencyLabel={currencyLabel(currency)}
              baseMinor={computed.totalMinor}
              addons={cat.addons.map((a) => ({
                id: a.id, name: a.name,
                priceLabel: `${formatMoney(a.priceMinor, currency, "fr")}${a.perHour ? ` ${b.perHour}` : ""}`,
                amountMinor: manualPrice({ ...offering!, priceMinor: 0 }, [a], real).totalMinor,
              }))}
              hidden={{ roomId: room!.id, offeringId: offering!.id, start: span.start.toISOString(), end: span.end.toISOString() }}
            />
          </Section>
        );
      })()}
    </div>
  );
}

function Stepper({ step }: { step: number }) {
  const labels = [t.stepService, t.stepWhen, t.stepClient];
  return (
    <ol className="mb-6 grid grid-cols-3 gap-2" aria-label={t.step.replace("{n}", String(step))}>
      {labels.map((label, i) => {
        const n = i + 1;
        const state = n < step ? "done" : n === step ? "current" : "todo";
        return (
          <li key={label} aria-current={state === "current" ? "step" : undefined} className="flex flex-col gap-2">
            <span className={`h-1 rounded-full ${state === "todo" ? "bg-line" : "bg-brand-line"}`} />
            <span className={`flex items-center gap-1.5 text-[13px] ${state === "todo" ? "text-ink-3" : "text-ink"} ${state === "current" ? "font-medium" : ""}`}>
              {state === "done" ? <Check size={14} strokeWidth={1.5} /> : <span className="timecode text-ink-3">{n}</span>}
              {label}
            </span>
          </li>
        );
      })}
    </ol>
  );
}

function Recap({ label, value, change, mono }: { label: string; value: string; change: string; mono?: boolean }) {
  return (
    <div className="flex min-h-12 items-center gap-4 border-b border-line py-2 text-[14px]">
      <span className="w-28 shrink-0 text-[13px] text-ink-3">{label}</span>
      <span className={`min-w-0 flex-1 truncate font-medium ${mono ? "timecode" : ""}`}>{value}</span>
      <Link href={change} className="text-[13px] text-ink-2 underline-offset-4 hover:text-ink hover:underline">{b.change}<LinkWait /></Link>
    </div>
  );
}

function Section({ label, children, className = "" }: { label: string; children: React.ReactNode; className?: string }) {
  return (
    <section className={`mt-8 ${className}`}>
      <h2 className="mb-3 text-[13px] text-ink-3">{label}</h2>
      {children}
    </section>
  );
}

function Sub({ label, children }: { label: string; children: React.ReactNode }) {
  return (
    <div className="mt-5">
      <h3 className="mb-2 text-[13px] text-ink-3">{label}</h3>
      <div className="flex flex-wrap gap-2">{children}</div>
    </div>
  );
}
