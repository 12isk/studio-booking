"use client";
import Link from "next/link";
import { useActionState, useId } from "react";
import { authInput, authLabel, authLink, authPrimary } from "@/components/auth-card";
import { SubmitButton } from "@/components/pending";
import { fr } from "@/lib/i18n/fr";
import { sendPasswordReset, type AuthState } from "../actions";

export function ForgotPasswordForm() {
  const [state, action] = useActionState<AuthState, FormData>(sendPasswordReset, {});
  const id = useId();
  return (
    <form action={action} className="space-y-4">
      <div>
        <label htmlFor={id} className={authLabel}>{fr.auth.email}</label>
        <input id={id} name="email" type="email" required autoComplete="email" className={authInput} />
      </div>
      {state.sent && <p role="status" className="text-[13px] text-ink-2">{fr.auth.resetSent}</p>}
      {state.error && <p role="alert" className="text-[13px] text-rec-ink">{fr.auth.linkError}</p>}
      <SubmitButton className={authPrimary}>{fr.auth.resetSend}</SubmitButton>
      <p className="text-center"><Link href="/connexion" className={authLink}>{fr.auth.backToSignIn}</Link></p>
    </form>
  );
}
