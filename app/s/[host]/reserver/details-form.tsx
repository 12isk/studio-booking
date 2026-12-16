"use client";
import { useActionState } from "react";
import { createHold, type HoldState } from "./actions";
import type { Dictionary } from "@/lib/i18n/fr";
import { formatMoney } from "@/lib/money";

type Props = {
  t: Dictionary["booking"];
  locale: "fr" | "en";
  hidden: { roomId: string; offeringId: string; date: string; start: string; minutes?: number };
  addons: { id: string; label: string }[];
  timeZone: string;
  summary: string;
  holdMinutes: number;
};

const input =
  "h-11 w-full rounded-lg border border-line-strong bg-surface px-3 text-[16px] text-ink placeholder:text-ink-3 transition-colors duration-150 ease-studio focus-visible:border-ink focus-visible:outline-none";
const label = "mb-1.5 block text-[13px] font-medium text-ink-2";

export function DetailsForm({ t, locale, hidden, addons, timeZone, summary, holdMinutes }: Props) {
  const [state, action, pending] = useActionState<HoldState, FormData>(createHold, { status: "idle" });

  if (state.status === "held") {
    const time = (iso: string) => new Intl.DateTimeFormat("fr-FR", { timeZone, hour: "2-digit", minute: "2-digit", hourCycle: "h23" }).format(new Date(iso));
    return (
      <div className="rounded-2xl border border-line bg-surface p-6">
        <p className="flex items-center gap-2 text-[13px] text-ink-3">
          {t.reference} <span className="timecode text-ink">{state.reference}</span>
        </p>
        <h2 className="mt-3 text-[24px] font-medium tracking-[-0.01em]">{t.heldTitle}</h2>
        <p className="mt-2 text-[15px] text-ink-2">{summary} · <span className="timecode">{time(state.start)} – {time(state.end)}</span></p>
        <dl className="mt-6 divide-y divide-line border-y border-line text-[14px]">
          <div className="flex h-11 items-center justify-between"><dt className="text-ink-2">{t.total}</dt><dd className="timecode">{formatMoney(state.totalMinor, state.currency, locale)}</dd></div>
          <div className="flex h-11 items-center justify-between"><dt className="text-ink-2">{t.deposit}</dt><dd className="timecode font-medium">{formatMoney(state.depositMinor, state.currency, locale)}</dd></div>
        </dl>
        <p className="mt-6 text-[14px] text-ink-2">{t.heldBody.replace("{minutes}", String(holdMinutes))}</p>
      </div>
    );
  }

  return (
    <form action={action} className="space-y-4">
      {Object.entries(hidden).map(([k, v]) => v !== undefined && <input key={k} type="hidden" name={k} value={String(v)} />)}
      {addons.length > 0 && (
        <fieldset>
          <legend className={label}>{t.addons}</legend>
          <div className="divide-y divide-line rounded-xl border border-line">
            {addons.map((a) => (
              <label key={a.id} className="flex h-12 cursor-pointer items-center gap-3 px-4 text-[15px]">
                <input type="checkbox" name="addonIds" value={a.id} className="size-4 accent-[var(--brand)]" />
                {a.label}
              </label>
            ))}
          </div>
        </fieldset>
      )}
      <div>
        <label htmlFor="name" className={label}>{t.name}</label>
        <input id="name" name="name" required minLength={2} maxLength={80} autoComplete="name" className={input} />
      </div>
      <div>
        <label htmlFor="phone" className={label}>{t.phone}</label>
        <input id="phone" name="phone" type="tel" required autoComplete="tel" inputMode="tel" className={input} />
      </div>
      <div>
        <label htmlFor="email" className={label}>{t.email}</label>
        <input id="email" name="email" type="email" required autoComplete="email" className={input} />
      </div>
      <div>
        <label htmlFor="note" className={label}>{t.note}</label>
        <textarea id="note" name="note" rows={3} maxLength={500} className={`${input} h-auto py-2`} />
      </div>
      {state.status === "error" && <p role="alert" className="text-[14px] text-rec-ink">{t.errors[state.error]}</p>}
      <button
        disabled={pending}
        className="h-12 w-full rounded-lg bg-brand text-[16px] font-medium text-brand-fg transition-[opacity,transform] duration-150 ease-studio hover:opacity-90 active:scale-[0.99] disabled:opacity-60"
      >
        {t.submit}
      </button>
    </form>
  );
}
