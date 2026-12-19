"use client";
import { useActionState, useState } from "react";
import { saveHours, type HoursState } from "./actions";
import { inputCls, labelCls } from "@/components/form-bits";
import { SettingsFooter } from "@/components/settings-footer";
import { endsNextDay, type HoursDay } from "@/lib/opening-hours";
import { fill } from "@/lib/i18n/fill";
import { fr } from "@/lib/i18n/fr";

const t = fr.hours;
const days = fr.weekdays as Record<number, string>;
const time = `${inputCls} timecode min-w-0 flex-1 px-2! max-md:h-11 sm:w-[120px] sm:flex-none`;
const BUFFERS = [0, 15, 30, 45, 60, 90, 120];
const LEADS = [0, 60, 120, 240, 720, 1440, 2880];
const HORIZONS = [14, 30, 60, 90, 180, 365];

const duration = (m: number) => (m === 0 ? t.none : m < 60 ? `${m} min` : m % 60 ? `${Math.floor(m / 60)} h ${m % 60}` : `${m / 60} h`);

/** A short list of usual values; one already saved that isn't in it stays available. */
function Choice({ name, label, hint, value, choices, text }: { name: string; label: string; hint: string; value: number; choices: number[]; text: (n: number) => string }) {
  const [v, setV] = useState(String(value));
  const all = choices.includes(value) ? choices : [...choices, value].sort((a, b) => a - b);
  return (
    <label className="block">
      <span className={labelCls}>{label}</span>
      <select name={name} value={v} onChange={(e) => setV(e.target.value)} className={`${inputCls} max-md:h-11`}>
        {all.map((n) => <option key={n} value={n}>{text(n)}</option>)}
      </select>
      <span className="mt-1.5 block text-[13px] text-ink-3">{hint}</span>
    </label>
  );
}

export function HoursForm(props: { slug: string; days: HoursDay[]; lossy: boolean; buffer: number; lead: number; horizon: number; wizard?: string }) {
  const [state, action, pending] = useActionState<HoursState, FormData>(saveHours.bind(null, props.slug), { status: "idle" });
  const [week, setWeek] = useState(props.days);
  const change = (weekday: number, patch: Partial<HoursDay>) => setWeek((w) => w.map((d) => (d.weekday === weekday ? { ...d, ...patch } : d)));
  const model = week.find((d) => d.open);

  return (
    <form action={action} onReset={(e) => e.preventDefault()}>
      {props.lossy && <p className="mb-5 rounded-xl border border-line bg-raised px-4 py-3 text-[14px]">{t.lossy}</p>}
      <ul className="divide-y divide-line rounded-xl border border-line">
        {week.map((d) => (
          <li key={d.weekday} className="flex min-h-14 flex-wrap items-center gap-x-4 px-4 py-1.5">
            <label className="flex h-11 w-32 cursor-pointer items-center gap-3 text-[14px]">
              <input type="checkbox" name={`open-${d.weekday}`} checked={d.open} onChange={(e) => change(d.weekday, { open: e.target.checked })} className="size-4 accent-[var(--ink)]" />
              {days[d.weekday]}
            </label>
            {d.open ? (
              <div className="flex items-center gap-x-2 gap-y-1.5 max-sm:w-full max-sm:flex-wrap max-sm:pb-2">
                <input type="time" name={`start-${d.weekday}`} required value={d.start} onChange={(e) => change(d.weekday, { start: e.target.value })} aria-label={`${days[d.weekday]}, ${t.opens}`} className={time} />
                <span aria-hidden="true" className="text-ink-3">–</span>
                <input type="time" name={`end-${d.weekday}`} required value={d.end} onChange={(e) => change(d.weekday, { end: e.target.value })} aria-label={`${days[d.weekday]}, ${t.closes}`} className={time} />
                {d.start === "00:00" && d.end === "00:00" ? <span className="text-[13px] text-ink-3 max-sm:w-full">{t.allDay}</span>
                  : d.start && d.end && endsNextDay(d.start, d.end) && <span className="text-[13px] text-ink-3 max-sm:w-full">{t.nextDay}</span>}
              </div>
            ) : <span className="text-[14px] text-ink-3">{t.closed}</span>}
          </li>
        ))}
      </ul>
      {model && (
        <button type="button" onClick={() => setWeek((w) => w.map((d) => ({ ...d, open: true, start: model.start, end: model.end })))}
          className="mt-2 inline-flex h-11 items-center text-[14px] text-ink-2 underline-offset-4 transition-colors duration-150 ease-studio hover:text-ink hover:underline">
          {fill(t.copy, { day: days[model.weekday].toLowerCase() })}
        </button>
      )}
      <div className="mt-6 grid grid-cols-1 gap-5 sm:grid-cols-3">
        <Choice name="bufferMinutes" label={t.buffer} hint={t.bufferHint} value={props.buffer} choices={BUFFERS} text={duration} />
        <Choice name="leadTimeMinutes" label={t.lead} hint={t.leadHint} value={props.lead} choices={LEADS} text={duration} />
        <Choice name="horizonDays" label={t.horizon} hint={t.horizonHint} value={props.horizon} choices={HORIZONS} text={(n) => fill(t.days, { n: String(n) })} />
      </div>
      <SettingsFooter wizard={props.wizard} pending={pending} saved={state.at} error={state.message && t[state.message]} />
    </form>
  );
}
