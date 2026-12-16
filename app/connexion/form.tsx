"use client";
import { useActionState, useId } from "react";
import { sendMagicLink, signInWithPassword, type AuthState } from "./actions";
import { fr } from "@/lib/i18n/fr";

const input =
  "h-10 w-full rounded-lg border border-line-strong bg-surface px-3 text-[15px] text-ink placeholder:text-ink-3 transition-colors duration-150 ease-studio hover:border-[rgb(23_23_23/0.24)] focus-visible:border-ink focus-visible:outline-none";
const label = "mb-1.5 block text-[13px] font-medium text-ink-2";
const primary =
  "h-10 w-full rounded-lg bg-ink text-[15px] font-medium text-white transition-[background-color,transform] duration-150 ease-studio hover:bg-[#2b2b2b] active:scale-[0.99] disabled:opacity-60";
const secondary =
  "h-10 w-full rounded-lg border border-line-strong bg-surface text-[15px] font-medium text-ink transition-[background-color,transform] duration-150 ease-studio hover:bg-raised active:scale-[0.99] disabled:opacity-60";

export function LoginForm() {
  const [pwState, pwAction, pwPending] = useActionState<AuthState, FormData>(signInWithPassword, {});
  const [mlState, mlAction, mlPending] = useActionState<AuthState, FormData>(sendMagicLink, {});
  const id = useId();
  return (
    <div>
      <form action={pwAction} className="space-y-4">
        <div>
          <label htmlFor={`${id}-email`} className={label}>{fr.auth.email}</label>
          <input id={`${id}-email`} name="email" type="email" required autoComplete="email" className={input} />
        </div>
        <div>
          <label htmlFor={`${id}-pw`} className={label}>{fr.auth.password}</label>
          <input id={`${id}-pw`} name="password" type="password" required autoComplete="current-password" className={input} />
        </div>
        {pwState.error && <p className="text-[13px] text-rec-ink">{fr.auth.error}</p>}
        <button disabled={pwPending} className={primary}>{fr.auth.signIn}</button>
      </form>

      <div className="my-6 flex items-center gap-3 text-[13px] text-ink-3">
        <span className="h-px flex-1 bg-line-strong" />
        {fr.auth.or}
        <span className="h-px flex-1 bg-line-strong" />
      </div>

      <form action={mlAction} className="space-y-3">
        <label htmlFor={`${id}-ml`} className="sr-only">{fr.auth.email}</label>
        <input id={`${id}-ml`} name="email" type="email" required autoComplete="email" placeholder={fr.auth.email} className={input} />
        <button disabled={mlPending} className={secondary}>{fr.auth.magicLink}</button>
        {mlState.sent && <p className="text-[13px] text-ink-2">{fr.auth.linkSent}</p>}
        {mlState.error && <p className="text-[13px] text-rec-ink">{fr.auth.linkError}</p>}
      </form>
    </div>
  );
}
