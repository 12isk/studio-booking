"use client";
import { useActionState, useId } from "react";
import { claimCode, type CodeState } from "./actions";
import { inputCls, labelCls } from "@/components/form-bits";
import { StepFooter, nextBtn } from "@/components/wizard-shell";
import { fr } from "@/lib/i18n/fr";

const t = fr.onboarding;

export function CodeForm() {
  const [state, action, pending] = useActionState<CodeState, FormData>(claimCode, {});
  const id = useId();
  return (
    <form action={action}>
      <label htmlFor={id} className={labelCls}>{fr.signup.code}</label>
      <input id={id} name="code" required maxLength={40} autoComplete="off" autoCapitalize="characters" spellCheck={false} className={`${inputCls} timecode h-11 max-w-xs uppercase`} />
      {state.error && <p role="alert" className="mt-2 text-[13px] text-rec-ink">{state.error === "invalid" ? t.codeInvalid : t.codeFailed}</p>}
      <StepFooter><button disabled={pending} className={nextBtn}>{t.next}</button></StepFooter>
    </form>
  );
}
