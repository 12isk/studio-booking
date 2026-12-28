import { Suspense } from "react";
import Link from "next/link";
import { connection } from "next/server";
import { ChevronLeft, ChevronRight } from "lucide-react";
import { PageHeader } from "@/components/app-shell";
import { pillCls } from "@/components/studio-header";
import { RecDot } from "@/components/logo";
import { Timeline, TimelineBones, rulerRange, type TimelineItem, type TimelineRow } from "@/components/timeline";
import { LinkWait } from "@/components/pending";
import { Bone, Loading, TextBone } from "@/components/skeleton";
import { getStudioContext } from "@/lib/dashboard";
import { loadCalendar } from "@/lib/calendar";
import { loadPendingRequests } from "@/lib/requests";
import { isoWeekday, localDateOf, localToUtc, wallMinutes } from "@/lib/time";
import { addDays, clock, dayLabel, deadlineLabel } from "@/lib/format";
import { fr } from "@/lib/i18n/fr";

const t = fr.cal;
type Search = { view?: string; date?: string; room?: string };

export default function CalendarPage({ params, searchParams }: PageProps<"/d/[slug]">) {
  return (
    <Suspense fallback={<CalendarSkeleton />}>
      <Calendar params={params} searchParams={searchParams as Promise<Search>} />
    </Suspense>
  );
}

function CalendarSkeleton() {
  return (
    <>
      <PageHeader title={t.calendar}>
        <Bone className="h-9 w-[132px] rounded-lg" /><Bone className="size-8 rounded-lg" /><Bone className="h-8 w-[94px] rounded-lg" /><Bone className="size-8 rounded-lg" />
      </PageHeader>
      <main className="w-full max-w-[1600px] px-6 py-6 md:px-8"><Loading><DayBones rooms={2} /></Loading></main>
    </>
  );
}

/** The timeline with its key, then the day's sessions. */
function DayBones({ rooms }: { rooms: number }) {
  return (
    <>
      <TimelineBones rows={rooms} />
      <div className="mt-10 max-w-[880px]">
        <p className="text-[13px] text-ink-3">{t.sessions}</p>
        <ul className="mt-3 divide-y divide-line border-y border-line">
          {[0, 1, 2].map((i) => (
            <li key={i} className="grid min-h-12 grid-cols-[112px_1fr_auto] items-center gap-4 py-2">
              <TextBone width="w-24" /><TextBone width={["w-32", "w-40", "w-28"][i]} /><TextBone className="text-[12px]" width="w-16" />
            </li>
          ))}
        </ul>
      </div>
    </>
  );
}

async function Calendar({ params, searchParams }: { params: Promise<{ slug: string }>; searchParams: Promise<Search> }) {
  const { slug } = await params;
  const sp = await searchParams;
  await connection();
  const ctx = await getStudioContext(slug);
  const tz = ctx.studio.timezone;
  const now = new Date();
  const today = localDateOf(now, tz);
  const date = sp.date && /^\d{4}-\d{2}-\d{2}$/.test(sp.date) ? sp.date : today;
  const view = sp.view === "week" ? "week" : "day";

  const days = view === "day" ? [date] : Array.from({ length: 7 }, (_, i) => addDays(date, i - (isoWeekday(date) - 1)));
  const from = localToUtc(days[0], 0, tz) ?? localToUtc(days[0], 60, tz)!;
  const to = localToUtc(days[days.length - 1], 2 * 1440, tz)!;
  const [cal, requests] = await Promise.all([
    loadCalendar(ctx.studio.id, from, to),
    loadPendingRequests(ctx.studio.id).catch(() => []),
  ]);
  const label = (r: (typeof cal.rooms)[number]) => (r.is_active ? r.name : `${r.name} (${fr.rooms.hidden.toLowerCase()})`);
  const room = cal.rooms.find((r) => r.id === sp.room) ?? cal.rooms[0];

  const minuteOf = (d: string, instant: Date) => wallMinutes(d, instant, tz);
  const toItem = (d: string) => ({
    booking: (b: (typeof cal.bookings)[number]): TimelineItem => ({
      id: b.id, start: b.start, end: b.end, kind: b.status, title: b.guestName, sub: `${clock(b.start, tz)}–${clock(b.end, tz)} · ${b.reference}`,
      href: `/d/${slug}/r/${b.reference}`,
    }),
    block: (b: (typeof cal.blocks)[number]): TimelineItem => ({
      id: `${b.id}-${d}`, start: b.start, end: b.end, kind: "blocked", title: b.reason || t.blocked, sub: `${clock(b.start, tz)}–${clock(b.end, tz)}`,
    }),
  });
  const bounds = (d: string) => ({ start: localToUtc(d, 0, tz) ?? localToUtc(d, 60, tz)!, end: localToUtc(d, 1440, tz) ?? localToUtc(d, 1500, tz)! });
  // A session belongs to the day it starts; blocked time shows on every day it overlaps (the timeline clamps it).
  const startsOn = (d: string, start: Date) => { const b = bounds(d); return start >= b.start && start < b.end; };
  const overlapsDay = (d: string, start: Date, end: Date) => { const b = bounds(d); return start < b.end && end > b.start; };

  const rows: TimelineRow[] =
    view === "day"
      ? cal.rooms.map((r) => ({
          key: r.id, label: label(r), date, today: date === today,
          items: [
            ...cal.blocks.filter((b) => (b.roomId === null || b.roomId === r.id) && overlapsDay(date, b.start, b.end)).map(toItem(date).block),
            ...cal.bookings.filter((b) => b.roomId === r.id && startsOn(date, b.start)).map(toItem(date).booking),
          ],
        }))
      : days.map((d) => ({
          key: d, label: dayLabel(d, "fr"), date: d, today: d === today,
          items: [
            ...cal.blocks.filter((b) => (b.roomId === null || b.roomId === room?.id) && overlapsDay(d, b.start, b.end)).map(toItem(d).block),
            ...cal.bookings.filter((b) => b.roomId === room?.id && startsOn(d, b.start)).map(toItem(d).booking),
          ],
        }));

  const weekdays = new Set(days.map(isoWeekday));
  const range = rulerRange(
    cal.hours.filter((h) => weekdays.has(h.weekday)).map((h) => ({ start: h.start_minute, end: h.end_minute })),
    rows.flatMap((r) => r.items.filter((i) => i.kind !== "blocked").map((i) => ({ start: minuteOf(r.date, i.start), end: minuteOf(r.date, i.end) }))),
  );

  const q = (over: Partial<Search>) => {
    const p = new URLSearchParams({ view, date, ...(room && view === "week" ? { room: room.id } : {}), ...over } as Record<string, string>);
    return `/d/${slug}?${p}`;
  };
  const shift = view === "day" ? 1 : 7;
  const title = view === "day" ? dayLabel(date, "fr", "long") : `${dayLabel(days[0], "fr")} – ${dayLabel(days[6], "fr")}`;
  const seg = (active: boolean) =>
    `inline-flex h-8 items-center rounded-md px-3 text-[13px] transition-colors duration-150 ease-studio ${active ? "bg-surface font-medium text-ink shadow-[0_1px_2px_rgb(0_0_0/0.06)]" : "text-ink-2 hover:text-ink"}`;
  const iconBtn = "flex size-8 items-center justify-center rounded-lg border border-line-strong text-ink-2 transition-colors duration-150 ease-studio hover:bg-raised hover:text-ink";
  const sessions = view === "day"
    ? cal.bookings.filter((b) => startsOn(date, b.start)).sort((a, b) => a.start.getTime() - b.start.getTime())
    : [];
  const roomName = (id: string) => cal.rooms.find((r) => r.id === id)?.name ?? "";
  const count = rows.reduce((n, r) => n + r.items.filter((i) => i.kind !== "blocked").length, 0);

  return (
    // Moving to another day or week keeps this page up: the links swap what is about to change for its skeleton.
    <div className="swap contents">
      <PageHeader title={<><span className="swap-live block first-letter:uppercase">{title}</span><span className="swap-any"><TextBone className="text-[15px]" width="w-40" /></span></>}>
        <div className="flex rounded-lg bg-raised p-0.5">
          <Link href={q({ view: "day" })} className={seg(view === "day")}>{t.day}<LinkWait area="day" /></Link>
          <Link href={q({ view: "week" })} className={seg(view === "week")}>{t.week}<LinkWait area="week" /></Link>
        </div>
        <Link href={q({ date: addDays(date, -shift) })} aria-label={t.prev} className={iconBtn}><ChevronLeft size={16} strokeWidth={1.5} /><LinkWait area={view} /></Link>
        <Link href={q({ date: today })} className="inline-flex h-8 items-center rounded-lg border border-line-strong px-3 text-[13px] text-ink transition-colors duration-150 ease-studio hover:bg-raised">{t.today}<LinkWait area={view} /></Link>
        <Link href={q({ date: addDays(date, shift) })} aria-label={t.next} className={iconBtn}><ChevronRight size={16} strokeWidth={1.5} /><LinkWait area={view} /></Link>
      </PageHeader>

      <main className="w-full max-w-[1600px] px-6 py-6 md:px-8">
        {requests.length > 0 && (
          <section className="mb-6 max-w-[880px]">
            <h2 className="text-[13px] text-ink-3">{fr.bookingPage.requests}</h2>
            <ul className="mt-2 divide-y divide-line border-y border-line">
              {requests.map((r) => (
                <li key={r.reference}>
                  <Link href={`/d/${slug}/r/${r.reference}`} className="grid min-h-11 grid-cols-[minmax(0,1fr)_auto] items-center gap-4 py-2 text-[14px] transition-colors duration-150 ease-studio hover:bg-raised sm:grid-cols-[176px_minmax(0,1fr)_120px_auto]">
                    <span className="timecode whitespace-nowrap text-ink"><span className="first-letter:uppercase">{dayLabel(localDateOf(r.start, tz), "fr")}</span> {clock(r.start, tz)}</span>
                    <span className="truncate font-medium">{r.guestName}</span>
                    <span className="hidden truncate text-ink-2 sm:block">{roomName(r.roomId)}</span>
                    <span className="hidden text-right text-[13px] text-ink-2 sm:block">
                      {fr.bookingPage.expires.replace("{time}", deadlineLabel(r.deadline, now, tz, "fr"))}
                    </span>
                  </Link>
                </li>
              ))}
            </ul>
          </section>
        )}
        {view === "week" && cal.rooms.length > 1 && (
          <div className="mb-4 flex flex-wrap gap-2">
            {cal.rooms.map((r) => (
              <Link key={r.id} href={q({ room: r.id })} className={`inline-flex h-8 items-center rounded-lg border px-3 text-[13px] transition-colors duration-150 ease-studio ${r.id === room?.id ? "border-transparent brand-fill" : "border-line-strong text-ink-2 hover:bg-raised"}`}>
                {label(r)}<LinkWait area="week" />
              </Link>
            ))}
          </div>
        )}
        <div className="swap-day"><Loading><DayBones rooms={cal.rooms.length} /></Loading></div>
        <div className="swap-week"><Loading><TimelineBones rows={7} /></Loading></div>
        <div className="swap-live">
        <div className="overflow-hidden rounded-xl border border-line">
          <Timeline rows={rows} timeZone={tz} now={now} labels={{ confirmed: t.confirmed, pending_approval: t.pending_approval, hold: t.hold, blocked: t.blocked }} {...range} />
        </div>
        <div className="mt-4 flex flex-wrap items-center gap-x-6 gap-y-2 text-[12px] text-ink-3">
          <span className="timecode">{count === 0 ? t.empty : `${count} ${count > 1 ? t.countMany : t.countOne}`}</span>
          <Legend className="bg-ink" label={t.confirmed} />
          <Legend className="border border-dashed border-ink" label={t.pending_approval} />
          <Legend className="border border-line-strong bg-raised" label={t.hold} />
          <Legend className="bg-[repeating-linear-gradient(135deg,var(--raised)_0_3px,var(--hatch-key)_3px_6px)]" label={t.blocked} />
        </div>

        {view === "day" && (
          <section className="mt-10 max-w-[880px]">
            <h2 className="text-[13px] text-ink-3">{t.sessions}</h2>
            {sessions.length ? (
              <ul className="mt-3 divide-y divide-line border-y border-line">
                {sessions.map((b) => (
                  <li key={b.id} className="grid min-h-12 grid-cols-[112px_1fr_auto] items-center gap-4 py-2 text-[14px] sm:grid-cols-[112px_1fr_140px_160px_104px]">
                    <span className="timecode text-ink">{clock(b.start, tz)}–{clock(b.end, tz)}</span>
                    <Link href={`/d/${slug}/r/${b.reference}`} className="truncate font-medium underline-offset-4 hover:underline">{b.guestName}</Link>
                    <span className="hidden truncate text-ink-2 sm:block">{roomName(b.roomId)}</span>
                    <span className="hidden items-center gap-2 text-ink-2 sm:flex">
                      {b.start <= now && now < b.end && b.status === "confirmed" && <RecDot />}
                      {t[b.status]}
                    </span>
                    <span className="timecode text-right text-[12px] text-ink-3">{b.reference}</span>
                  </li>
                ))}
              </ul>
            ) : (
              <div className="mt-3 flex min-h-16 items-center justify-between gap-4 border-y border-line py-3 text-[14px]">
                <span className="text-ink-2">{t.emptyDay}</span>
                <Link href={`/d/${slug}/reservation`} className={`${pillCls} h-10 px-5 text-[14px]`}>{t.addBooking}</Link>
              </div>
            )}
          </section>
        )}
        </div>
      </main>
    </div>
  );
}

function Legend({ className, label }: { className: string; label: string }) {
  return (
    <span className="inline-flex items-center gap-2">
      <span aria-hidden="true" className={`h-3 w-5 rounded-[3px] ${className}`} />
      {label}
    </span>
  );
}
