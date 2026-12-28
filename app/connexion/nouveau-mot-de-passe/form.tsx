"use client";
import { useActionState, useId } from "react";
import { authInput, authLabel, authPrimary } from "@/components/auth-card";
import { SubmitButton } from "@/components/pending";
import { fr } from "@/lib/i18n/fr";
import { PASSWORD_MIN } from "@/lib/password";
import { saveNewPassword, type NewPasswordState } from "../actions";

export function NewPasswordForm({ email }: { email: string }) {
  const [state, action] = useActionState<NewPasswordState, FormData>(saveNewPassword, {});
  const id = useId();
  return (
    <form action={action} className="space-y-4">
      {/* Read-only, so the password manager saves the new password under the right account. */}
      <div>
        <label htmlFor={`${id}-email`} className={authLabel}>{fr.auth.email}</label>
        <input id={`${id}-email`} type="email" value={email} readOnly autoComplete="username" className={`${authInput} text-ink-2`} />
      </div>
      <div>
        <label htmlFor={`${id}-pw`} className={authLabel}>{fr.auth.newPassword}</label>
        <input id={`${id}-pw`} name="password" type="password" required minLength={PASSWORD_MIN} autoComplete="new-password" className={authInput} />
      </div>
      <div>
        <label htmlFor={`${id}-confirm`} className={authLabel}>{fr.auth.confirmPassword}</label>
        <input id={`${id}-confirm`} name="confirm" type="password" required minLength={PASSWORD_MIN} autoComplete="new-password" className={authInput} />
      </div>
      {state.error && <p role="alert" className="text-[13px] text-rec-ink">{fr.auth.passwordErrors[state.error]}</p>}
      <SubmitButton className={authPrimary}>{fr.auth.savePassword}</SubmitButton>
    </form>
  );
}
