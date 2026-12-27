"use client";
import { useActionState, useId } from "react";
import { inputCls, labelCls } from "@/components/form-bits";
import { SettingsFooter } from "@/components/settings-footer";
import { fr } from "@/lib/i18n/fr";
import { LEGAL_MAX } from "@/lib/legal/input";
import { saveLegal, type LegalState } from "./legal-actions";

const t = fr.legalSettings;
type Field = keyof typeof LEGAL_MAX;

export function LegalForm({ slug, country, values }: { slug: string; country: string; values: Record<Field, string> }) {
  const [state, action, pending] = useActionState<LegalState, FormData>(saveLegal.bind(null, slug), {});
  const id = useId();
  const field = (name: Field, label: string, hint?: string) => (
    <div>
      <label htmlFor={`${id}-${name}`} className={labelCls}>{label}</label>
      <input id={`${id}-${name}`} name={name} defaultValue={values[name]} maxLength={LEGAL_MAX[name]} aria-describedby={hint && `${id}-${name}-hint`} className={`${inputCls} max-md:h-11`} />
      {hint && <p id={`${id}-${name}-hint`} className="mt-1.5 text-[13px] text-ink-3">{hint}</p>}
    </div>
  );
  return (
    <section id="mentions" className="scroll-mt-20">
      <h2 className="text-[16px] font-medium">{t.title}</h2>
      <p className="mt-1 mb-6 text-[14px] text-ink-2">{t.hint}</p>
      <form action={action} onReset={(e) => e.preventDefault()} className="space-y-5">
        {field("legalName", t.legalName, t.legalNameHint)}
        {field("legalForm", t.legalForm, t.legalFormHint)}
        {field("legalNumber", country === "CI" ? t.rccm : t.siret)}
        {field("legalAddress", t.legalAddress)}
        {field("director", t.director, t.directorHint)}
        <SettingsFooter pending={pending} saved={state.saved} error={state.error && t.errors[state.error]} />
      </form>
    </section>
  );
}
