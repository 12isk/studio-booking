"use client";
import { useActionState, useState, type ReactNode } from "react";
import { saveRules, type RulesState } from "./actions";
import { inputCls, labelCls } from "@/components/form-bits";
import { SettingsFooter } from "@/components/settings-footer";
import { refundRuleLines } from "@/lib/guest-refund";
import { RuleFieldsInput, ruleFromFields } from "@/lib/booking-rules";
import { fr } from "@/lib/i18n/fr";

const t = fr.rules;
type Values = { bookingMode: "request" | "instant"; depositPercent: string; requestExpiryHours: string; fullHours: string; partialPercent: string; partialHours: string };

export function RulesForm({ slug, initial, custom, wizard }: { slug: string; initial: Values; custom: string[] | null; wizard?: string }) {
  const [state, action, pending] = useActionState<RulesState, FormData>(saveRules.bind(null, slug), { status: "idle" });
  const [v, setV] = useState(initial);
  const set = (k: keyof Values) => (e: { target: { value: string } }) => setV((old) => ({ ...old, [k]: e.target.value }));
  const rule = RuleFieldsInput.safeParse(v);
  const number = (k: Exclude<keyof Values, "bookingMode">, label: string, unit: string, min: number, max: number, hint?: ReactNode) => (
    <label className="block">
      <span className={labelCls}>{label}</span>
      <span className="flex items-center gap-2">
        <input type="number" name={k} required min={min} max={max} step={1} inputMode="numeric" value={v[k]} onChange={set(k)} className={`${inputCls} timecode w-24! max-md:h-11`} />
        <span className="whitespace-nowrap text-[14px] text-ink-2">{unit}</span>
      </span>
      {hint && <span className="mt-1.5 block text-[13px] text-ink-3">{hint}</span>}
    </label>
  );

  return (
    <form action={action} onReset={(e) => e.preventDefault()}>
      <div className="space-y-8">
        <fieldset>
          <legend className={labelCls}>{t.mode}</legend>
          <div className="grid grid-cols-1 gap-3 sm:grid-cols-2">
            {(["instant", "request"] as const).map((m) => (
              <label key={m} className="flex cursor-pointer gap-3 rounded-xl border border-line-strong p-4 transition-colors duration-150 ease-studio has-checked:border-ink has-focus-visible:border-ink">
                <input type="radio" name="bookingMode" value={m} checked={v.bookingMode === m} onChange={set("bookingMode")} className="mt-0.5 size-4 shrink-0 accent-[var(--ink)]" />
                <span><span className="block text-[14px] font-medium">{t.modes[m].title}</span><span className="mt-1 block text-[13px] text-ink-2">{t.modes[m].hint}</span></span>
              </label>
            ))}
          </div>
          {v.bookingMode === "request"
            ? <div className="mt-4">{number("requestExpiryHours", t.expiry, t.hours, 1, 168, t.expiryHint)}</div>
            : <input type="hidden" name="requestExpiryHours" value={v.requestExpiryHours} />}
        </fieldset>

        {number("depositPercent", t.deposit, "%", 10, 100, t.depositHint)}

        <fieldset>
          <legend className={labelCls}>{t.refund}</legend>
          {custom && (
            <div className="mb-4 rounded-xl border border-line bg-raised px-4 py-3 text-[14px]">
              <p>{t.custom}</p>
              <ul className="mt-1.5 text-ink-2">{custom.map((l) => <li key={l}>{l}</li>)}</ul>
            </div>
          )}
          <div className="grid grid-cols-1 gap-5 sm:grid-cols-3">
            {number("fullHours", t.full, t.hoursBefore, 0, 720)}
            {number("partialPercent", t.partial, "%", 0, 100)}
            {number("partialHours", t.partialUntil, t.hoursBefore, 0, 720)}
          </div>
          <div aria-live="polite" className="mt-4 rounded-xl bg-raised px-4 py-3 text-[14px]">
            {rule.success ? <ul className="space-y-0.5">{refundRuleLines(ruleFromFields(rule.data), "fr").map((l) => <li key={l}>{l}</li>)}</ul> : <p className="text-rec-ink">{t.invalid}</p>}
          </div>
          <p className="mt-1.5 text-[13px] text-ink-3">{t.newOnly}</p>
        </fieldset>
      </div>
      <SettingsFooter wizard={wizard} pending={pending} saved={state.at} error={state.message && t[state.message]} />
    </form>
  );
}
