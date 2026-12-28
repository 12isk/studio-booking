"use client";
import Link from "next/link";
import { useActionState, useId } from "react";
import { authInput, authLabel, authLink, authPrimary } from "@/components/auth-card";
import { SubmitButton } from "@/components/pending";
import { fill } from "@/lib/i18n/fill";
import { fr } from "@/lib/i18n/fr";
import { requestLink, type SignupState } from "./actions";

const t = fr.signup;

export function SignupForm() {
  const [state, action] = useActionState<SignupState, FormData>(requestLink, {});
  const id = useId();
  if (state.sentTo) {
    return (
      <div role="status">
        <p className="text-[15px] font-medium">{t.sentTitle}</p>
        <p className="mt-2 text-[14px] leading-[22px] text-ink-2">{fill(t.sentBody, { email: state.sentTo })}</p>
      </div>
    );
  }
  return (
    <form action={action} className="space-y-4">
      <div>
        <label htmlFor={`${id}-code`} className={authLabel}>{t.code}</label>
        <input id={`${id}-code`} name="code" required maxLength={40} defaultValue={state.code} autoComplete="off" autoCapitalize="characters" spellCheck={false} className={`${authInput} timecode h-11 uppercase`} />
      </div>
      <div>
        <label htmlFor={`${id}-email`} className={authLabel}>{t.email}</label>
        <input id={`${id}-email`} name="email" type="email" required maxLength={200} defaultValue={state.email} autoComplete="email" className={`${authInput} h-11`} />
      </div>
      {state.error && <p role="alert" className="text-[13px] text-rec-ink">{t.errors[state.error]}</p>}
      <SubmitButton className={`${authPrimary} h-11`}>{t.submit}</SubmitButton>
      <p className="text-center"><Link href="/connexion?next=/onboarding" className={authLink}>{t.haveAccount}</Link></p>
    </form>
  );
}
