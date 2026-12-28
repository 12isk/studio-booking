"use client";
import Link from "next/link";
import { useActionState, useId } from "react";
import { sendMagicLink, signInWithPassword, type AuthState } from "./actions";
import { authInput, authLabel, authLink, authPrimary } from "@/components/auth-card";
import { SubmitButton } from "@/components/pending";
import { fr } from "@/lib/i18n/fr";

const secondary =
  "h-10 w-full rounded-lg border border-line-strong bg-surface text-[15px] font-medium text-ink transition-[background-color,transform] duration-150 ease-studio hover:bg-raised active:scale-[0.99] disabled:opacity-60";

export function LoginForm({ next }: { next?: string }) {
  const [pwState, pwAction] = useActionState<AuthState, FormData>(signInWithPassword, {});
  const [mlState, mlAction] = useActionState<AuthState, FormData>(sendMagicLink, {});
  const id = useId();
  return (
    <div>
      <form action={pwAction} className="space-y-4">
        {next && <input type="hidden" name="next" value={next} />}
        <div>
          <label htmlFor={`${id}-email`} className={authLabel}>{fr.auth.email}</label>
          <input id={`${id}-email`} name="email" type="email" required autoComplete="email" className={authInput} />
        </div>
        <div>
          <label htmlFor={`${id}-pw`} className={authLabel}>{fr.auth.password}</label>
          <input id={`${id}-pw`} name="password" type="password" required autoComplete="current-password" className={authInput} />
        </div>
        {pwState.error && <p className="text-[13px] text-rec-ink">{fr.auth.error}</p>}
        <SubmitButton className={authPrimary}>{fr.auth.signIn}</SubmitButton>
        <p className="text-center"><Link href="/connexion/mot-de-passe-oublie" className={authLink}>{fr.auth.forgot}</Link></p>
      </form>

      <div className="my-6 flex items-center gap-3 text-[13px] text-ink-3">
        <span className="h-px flex-1 bg-line-strong" />
        {fr.auth.or}
        <span className="h-px flex-1 bg-line-strong" />
      </div>

      <form action={mlAction} className="space-y-3">
        {next && <input type="hidden" name="next" value={next} />}
        <label htmlFor={`${id}-ml`} className="sr-only">{fr.auth.email}</label>
        <input id={`${id}-ml`} name="email" type="email" required autoComplete="email" placeholder={fr.auth.email} className={authInput} />
        <SubmitButton className={secondary}>{fr.auth.magicLink}</SubmitButton>
        {mlState.sent && <p className="text-[13px] text-ink-2">{fr.auth.linkSent}</p>}
        {mlState.error && <p className="text-[13px] text-rec-ink">{fr.auth.linkError}</p>}
      </form>
    </div>
  );
}
