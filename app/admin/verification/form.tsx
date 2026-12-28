"use client";
import { useActionState, useId } from "react";
import { authInput, authLabel, authPrimary } from "@/components/auth-card";
import { SubmitButton } from "@/components/pending";
import { fr } from "@/lib/i18n/fr";
import { startSetup, verifyCode, type CodeState, type SetupState } from "./actions";

const t = fr.admin.verify;

export function CodeForm({ factorId, next }: { factorId: string; next?: string }) {
  const [state, action] = useActionState<CodeState, FormData>(verifyCode, {});
  const id = useId();
  return (
    <form action={action} className="space-y-4">
      <input type="hidden" name="factor" value={factorId} />
      {next && <input type="hidden" name="next" value={next} />}
      <div>
        <label htmlFor={id} className={authLabel}>{t.code}</label>
        <input id={id} name="code" required autoFocus inputMode="numeric" autoComplete="one-time-code" maxLength={8}
          aria-invalid={!!state.error} aria-describedby={state.error ? `${id}-error` : undefined}
          className={`timecode ${authInput} max-md:h-11`} />
      </div>
      {state.error && <p id={`${id}-error`} role="alert" className="text-[13px] text-rec-ink">{t.errors[state.error]}</p>}
      <SubmitButton className={`${authPrimary} max-md:h-11`}>{t.submit}</SubmitButton>
    </form>
  );
}

export function SetupForm({ next }: { next?: string }) {
  const [state, action] = useActionState<SetupState, FormData>(startSetup, {});
  if (!state.factorId) {
    return (
      <form action={action} className="space-y-4">
        <p className="text-[14px] leading-relaxed text-ink-2">{t.setupHint}</p>
        {state.error && <p role="alert" className="text-[13px] text-rec-ink">{t.errors.failed}</p>}
        <SubmitButton className={`${authPrimary} max-md:h-11`}>{t.setup}</SubmitButton>
      </form>
    );
  }
  return (
    <div className="space-y-6">
      <p className="text-[14px] leading-relaxed text-ink-2">{t.scan}</p>
      {/* Always on a light ground: cameras can't read the code on a dark one. */}
      <div className="light mx-auto w-fit rounded-xl border border-line bg-surface p-3">
        {/* eslint-disable-next-line @next/next/no-img-element -- a data: image made by Supabase */}
        <img src={state.qr} alt={t.qrAlt} width={184} height={184} />
      </div>
      <details>
        <summary className="flex min-h-11 cursor-pointer list-none items-center text-[13px] [&::-webkit-details-marker]:hidden text-ink-2 underline-offset-4 hover:text-ink hover:underline">{t.noCamera}</summary>
        <p className="timecode mt-2 select-all break-all rounded-lg bg-raised p-3 text-[13px]">{state.secret}</p>
      </details>
      <CodeForm factorId={state.factorId} next={next} />
    </div>
  );
}
