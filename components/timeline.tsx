import Link from "next/link";
import { wallMinutes } from "@/lib/time";
import { hhmm } from "@/lib/format";
import { Bone, TextBone } from "@/components/skeleton";

export type TimelineItem = {
  id: string; start: Date; end: Date; kind: "confirmed" | "pending_approval" | "hold" | "blocked"; title: string; sub: string;
  /** Booking page; blocks have none. */
  href?: string;
};
export type TimelineRow = { key: string; label: string; date: string; items: TimelineItem[]; today?: boolean };

const KIND: Record<TimelineItem["kind"], string> = {
  confirmed: "bg-ink text-on-ink",
  pending_approval: "border border-dashed border-ink bg-surface text-ink",
  hold: "border border-line-strong bg-raised text-ink-2",
  blocked: "text-ink-3 bg-[repeating-linear-gradient(135deg,var(--raised)_0_6px,var(--hatch)_6px_12px)]",
};

// The day drawn like an arrangement view: one track per row, sessions as blocks on a shared time ruler.
export function Timeline({ rows, startMinute, endMinute, timeZone, now, labels }: {
  rows: TimelineRow[]; startMinute: number; endMinute: number; timeZone: string; now: Date; labels: Record<TimelineItem["kind"], string>;
}) {
  const span = endMinute - startMinute;
  const step = span > 14 * 60 ? 120 : 60;
  const ticks: number[] = [];
  for (let m = Math.ceil(startMinute / step) * step; m <= endMinute; m += step) ticks.push(m);
  const pct = (m: number) => `${((m - startMinute) / span) * 100}%`;
  const minuteOf = (date: string, instant: Date) => wallMinutes(date, instant, timeZone);

  return (
    <div className="overflow-x-auto">
      <div className="min-w-[720px]">
        <div className="grid grid-cols-[136px_1fr] border-b border-line">
          <div />
          <div className="relative h-8">
            {ticks.map((m) => (
              <span key={m} className={`timecode absolute top-2 text-[11px] text-ink-3 ${m === endMinute ? "-translate-x-full pr-1" : m === startMinute ? "pl-1" : "-translate-x-1/2"}`} style={{ left: pct(m) }}>
                {hhmm(m)}
              </span>
            ))}
          </div>
        </div>
        {rows.map((row) => {
          const nowMin = row.today ? minuteOf(row.date, now) : null;
          return (
            <div key={row.key} className="grid grid-cols-[136px_1fr] border-b border-line last:border-b-0">
              <div className="flex h-16 items-center gap-2 px-4 text-[13px] text-ink-2">
                <span className="truncate">{row.label}</span>
              </div>
              <div className="relative h-16">
                {ticks.map((m) => (
                  <span key={m} aria-hidden="true" className="absolute inset-y-0 w-px bg-line" style={{ left: pct(m) }} />
                ))}
                {row.items.map((it) => {
                  const s = Math.max(minuteOf(row.date, it.start), startMinute);
                  const e = Math.min(minuteOf(row.date, it.end), endMinute);
                  if (e <= s) return null;
                  const props = {
                    title: `${labels[it.kind]} · ${it.title} · ${it.sub}`,
                    className: `absolute top-2 bottom-2 overflow-hidden rounded-lg px-2 py-1.5 ${KIND[it.kind]}${it.href ? " transition-opacity duration-150 ease-studio hover:opacity-85" : ""}`,
                    style: { left: `calc(${pct(s)} + 1px)`, width: `calc(${((e - s) / span) * 100}% - 2px)` },
                  };
                  const body = (
                    <>
                      <p className="truncate text-[12px] font-medium leading-4">{it.title}</p>
                      <p className="timecode truncate text-[11px] leading-4 opacity-70">{it.sub}</p>
                    </>
                  );
                  return it.href ? <Link key={it.id} href={it.href} {...props}>{body}</Link> : <div key={it.id} {...props}>{body}</div>;
                })}
                {nowMin !== null && nowMin >= startMinute && nowMin <= endMinute && (
                  <span aria-hidden="true" className="absolute inset-y-0 w-px bg-rec" style={{ left: pct(nowMin) }}>
                    <span className="absolute -top-1 -left-[3.5px] size-2 rounded-full bg-rec" />
                  </span>
                )}
              </div>
            </div>
          );
        })}
      </div>
    </div>
  );
}

/** The timeline while it loads: its tracks, with a grey session here and there, then the key under it. */
export function TimelineBones({ rows }: { rows: number }) {
  const spots = ["left-[12%] w-[22%]", "left-[48%] w-[18%]", "left-[28%] w-[26%]", "left-[62%] w-[20%]"];
  return (
    <>
      <div className="overflow-hidden rounded-xl border border-line">
        <div className="h-[33px] border-b border-line" />
        {Array.from({ length: rows }, (_, i) => (
          <div key={i} className="grid grid-cols-[136px_1fr] border-b border-line last:border-b-0">
            <div className="flex h-16 items-center px-4"><TextBone className="text-[13px]" width="w-16" /></div>
            <div className="relative h-16"><Bone className={`absolute inset-y-2 rounded-lg ${spots[i % spots.length]}`} /></div>
          </div>
        ))}
      </div>
      <TextBone className="mt-4 text-[12px]" width="w-72" />
    </>
  );
}

/** Ruler range for the rows: opening hours of the shown weekdays, widened to fit every item, whole hours. */
export function rulerRange(windows: { start: number; end: number }[], items: { start: number; end: number }[]) {
  const all = [...windows, ...items];
  if (!all.length) return { startMinute: 8 * 60, endMinute: 22 * 60 };
  const start = Math.max(0, Math.min(...all.map((w) => w.start)));
  const end = Math.min(48 * 60, Math.max(...all.map((w) => w.end)));
  return { startMinute: Math.floor(start / 60) * 60, endMinute: Math.max(Math.ceil(end / 60) * 60, Math.floor(start / 60) * 60 + 240) };
}
