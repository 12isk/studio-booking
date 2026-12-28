"use client";
import Link from "next/link";
import { useActionState, useId } from "react";
import { authInput, authLabel, authLink, authPrimary } from "@/components/auth-card";
import { SubmitButton } from "@/components/pending";
import { fill } from "@/lib/i18n/fill";
import { fr } from "@/lib/i18n/fr";
import { PASSWORD_MIN } from "@/lib/password";
import { acceptSignedIn, createAccount, type AcceptState } from "./actions";

const t = fr.invitation;

function ErrorLine({ error }: { error: NonNullable<AcceptState["error"]> }) {
  const text = error === "account_exists" ? t.exists
    : error in t.errors ? t.errors[error as keyof typeof t.errors]
    : fr.auth.passwordErrors[error as keyof typeof fr.auth.passwordErrors];
  return <p role="alert" className="text-[13px] text-rec-ink">{text}</p>;
}

export function CreateAccountForm({ token, email }: { token: string; email: string }) {
  const [state, action] = useActionState<AcceptState, FormData>(createAccount.bind(null, token), {});
  const id = useId();
  const signIn = `/connexion?next=${encodeURIComponent(`/invitation/${token}`)}`;
  return (
    <form action={action} className="space-y-4">
      {/* Read-only and never sent: the server takes the email from the invitation. */}
      <div>
        <label htmlFor={`${id}-email`} className={authLabel}>{fr.auth.email}</label>
        <input id={`${id}-email`} type="email" value={email} readOnly autoComplete="username" className={`${authInput} h-11 text-ink-2`} />
      </div>
      <div>
        <label htmlFor={`${id}-pw`} className={authLabel}>{fr.auth.password}</label>
        <input id={`${id}-pw`} name="password" type="password" required minLength={PASSWORD_MIN} autoComplete="new-password" aria-describedby={`${id}-hint`} className={`${authInput} h-11`} />
        <p id={`${id}-hint`} className="mt-1.5 text-[13px] text-ink-3">{fr.auth.newHint}</p>
      </div>
      <div>
        <label htmlFor={`${id}-confirm`} className={authLabel}>{fr.auth.confirmPassword}</label>
        <input id={`${id}-confirm`} name="confirm" type="password" required minLength={PASSWORD_MIN} autoComplete="new-password" className={`${authInput} h-11`} />
      </div>
      {state.error && <ErrorLine error={state.error} />}
      {state.error === "account_exists"
        ? <Link href={signIn} className={`${authPrimary} flex h-11 items-center justify-center`}>{t.toSignIn}</Link>
        : <SubmitButton className={`${authPrimary} h-11`}>{t.create}</SubmitButton>}
      {state.error !== "account_exists" && <p className="text-center"><Link href={signIn} className={authLink}>{fr.signup.haveAccount}</Link></p>}
    </form>
  );
}

export function AcceptForm({ token, email }: { token: string; email: string }) {
  const [state, action] = useActionState<AcceptState, FormData>(acceptSignedIn.bind(null, token), {});
  return (
    <form action={action} className="space-y-4">
      <p className="text-[14px] text-ink-2">{fill(t.signedInAs, { email })}</p>
      {state.error && <ErrorLine error={state.error} />}
      <SubmitButton className={`${authPrimary} h-11`}>{t.accept}</SubmitButton>
    </form>
  );
}
