"use client";
import { useActionState } from "react";
import { sendMagicLink, signInWithPassword, type AuthState } from "./actions";
import { fr } from "@/lib/i18n/fr";

const input = "w-full rounded-lg border border-neutral-300 px-3 py-2 text-base";

export function LoginForm() {
  const [pwState, pwAction, pwPending] = useActionState<AuthState, FormData>(signInWithPassword, {});
  const [mlState, mlAction, mlPending] = useActionState<AuthState, FormData>(sendMagicLink, {});
  return (
    <div className="space-y-8">
      <form action={pwAction} className="space-y-3">
        <input name="email" type="email" required autoComplete="email" placeholder={fr.auth.email} className={input} />
        <input name="password" type="password" required autoComplete="current-password" placeholder={fr.auth.password} className={input} />
        {pwState.error && <p className="text-sm text-red-700">{fr.auth.error}</p>}
        <button disabled={pwPending} className="w-full rounded-lg bg-brand px-4 py-2 text-brand-fg">{fr.auth.signIn}</button>
      </form>
      <form action={mlAction} className="space-y-3 border-t border-neutral-200 pt-6">
        <input name="email" type="email" required autoComplete="email" placeholder={fr.auth.email} className={input} />
        <button disabled={mlPending} className="w-full rounded-lg border border-neutral-300 px-4 py-2">{fr.auth.magicLink}</button>
        {mlState.sent && <p className="text-sm text-green-700">{fr.auth.linkSent}</p>}
        {mlState.error && <p className="text-sm text-red-700">{fr.auth.linkError}</p>}
      </form>
    </div>
  );
}
