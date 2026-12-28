"use client";
import type { CSSProperties } from "react";
import { useActionState, useState } from "react";
import { lookupStep, type LookupState } from "./actions";
import type { Dictionary } from "@/lib/i18n/fr";
import { pillCls } from "@/components/studio-header";
import { SubmitButton } from "@/components/pending";

const input =
  "h-11 w-full rounded-lg border border-line-strong bg-surface px-3 text-[16px] text-ink placeholder:text-ink-3 transition-colors duration-150 ease-studio focus-visible:border-ink focus-visible:outline-none";
const label = "mb-1.5 block text-[14px] text-ink-2";
const textLink = "text-[14px] text-ink-2 underline-offset-4 transition-colors duration-150 ease-studio hover:text-ink hover:underline";

type T = Dictionary["lookup"];

/** "Use another number" remounts the steps with a fresh state. */
export function LookupForm({ t }: { t: T }) {
  const [round, setRound] = useState(0);
  return <Steps key={round} t={t} restart={() => setRound((n) => n + 1)} />;
}

// The phone stays in this component's state between steps: never in a URL.
function Steps({ t, restart }: { t: T; restart: () => void }) {
  const [state, action, pending] = useActionState<LookupState, FormData>(lookupStep, { step: "phone" });
  const message = state.error ? (state.error === "failed" ? t.results.failed : t.errors[state.error]) : null;
  const alert = message && <p role="alert" className="mt-2 text-[14px] text-rec-ink">{message}</p>;

  if (state.step === "phone") {
    return (
      <form action={action} className="rise-in mt-8" style={{ "--i": 1 } as CSSProperties}>
        <input type="hidden" name="intent" value="send" />
        <p className="text-[14px] text-ink-2">{t.phoneIntro}</p>
        <label htmlFor="phone" className={`${label} mt-6`}>{t.phone}</label>
        <input id="phone" name="phone" type="tel" autoComplete="tel" required className={input} />
        {alert}
        <SubmitButton className={`${pillCls} mt-6 h-12 w-full px-6 text-[16px]`}>{t.sendCode}</SubmitButton>
      </form>
    );
  }

  return (
    <div className="rise-in mt-8" style={{ "--i": 1 } as CSSProperties}>
      <p className="text-[14px] text-ink-2">{t.codeIntro}</p>
      <form action={action} className="mt-6">
        <input type="hidden" name="phone" value={state.phone} />
        <label htmlFor="code" className={label}>{t.code}</label>
        <input id="code" name="code" inputMode="numeric" autoComplete="one-time-code" pattern="\d{6}" maxLength={6} required
          className={`${input} timecode tracking-[0.3em]`} />
        {alert}
        <SubmitButton name="intent" value="check" disabled={pending} className={`${pillCls} mt-6 h-12 w-full px-6 text-[16px]`}>{t.checkCode}</SubmitButton>
      </form>
      <div className="mt-6 flex flex-wrap items-center justify-between gap-3">
        <form action={action}>
          <input type="hidden" name="intent" value="send" />
          <input type="hidden" name="phone" value={state.phone} />
          <SubmitButton disabled={pending} className={textLink}>{t.resend}</SubmitButton>
        </form>
        <button type="button" onClick={restart} className={textLink}>{t.changePhone}</button>
      </div>
    </div>
  );
}
