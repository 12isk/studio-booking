"use client";
import { useActionState, useId, useState, type ReactNode } from "react";
import { createStudio, updateStudio, type IdentityField, type IdentityState } from "./actions";
import { inputCls, labelCls } from "@/components/form-bits";
import { StepFooter, nextBtn } from "@/components/wizard-shell";
import { SubmitButton } from "@/components/pending";
import { suggestSlug } from "@/lib/slug";
import { fr } from "@/lib/i18n/fr";

const t = fr.onboarding;
export type IdentityValues = Record<IdentityField, string>;
const blank: IdentityValues = { name: "", slug: "", country: "", contactEmail: "", contactPhone: "", address: "" };
const input = `${inputCls} h-11 text-[16px] sm:text-[15px]`;

/** Step 1. Without `slug` it creates the studio; with it, the country is settled and only shown. */
export function StudioForm({ slug, initial, rootDomain }: { slug?: string; initial?: Partial<IdentityValues>; rootDomain: string }) {
  const [state, action] = useActionState<IdentityState, FormData>(slug ? updateStudio.bind(null, slug) : createStudio, {});
  // Controlled, so a refused form keeps what was typed (React resets uncontrolled fields after an action).
  const [v, setV] = useState<IdentityValues>({ ...blank, ...initial });
  const [slugEdited, setSlugEdited] = useState(Boolean(slug));
  const id = useId();
  const set = (k: IdentityField) => (e: { target: { value: string } }) => {
    const value = e.target.value;
    if (k === "slug") setSlugEdited(value !== "");
    setV((old) => ({ ...old, [k]: value, ...(k === "name" && !slugEdited ? { slug: suggestSlug(value) } : {}) }));
  };
  const field = (k: IdentityField, label: string, control: (props: { id: string; name: string; "aria-invalid": boolean; "aria-describedby": string }) => ReactNode, hint?: ReactNode) => {
    const error = state.errors?.[k];
    return (
      <div>
        <label htmlFor={`${id}-${k}`} className={labelCls}>{label}</label>
        {control({ id: `${id}-${k}`, name: k, "aria-invalid": Boolean(error), "aria-describedby": `${id}-${k}-note` })}
        {(error || hint) && (
          <p id={`${id}-${k}-note`} role={error ? "alert" : undefined} className={`mt-1.5 text-[13px] ${error ? "text-rec-ink" : "text-ink-3"}`}>
            {error ? t.errors[error === "invalid" ? k : error] : hint}
          </p>
        )}
      </div>
    );
  };
  const country = v.country === "FR" || v.country === "CI" ? v.country : null;

  return (
    // React resets a form after its action, which would blank the controlled select.
    <form action={action} onReset={(e) => e.preventDefault()}>
      <div className="grid grid-cols-1 gap-5">
        {field("name", t.name, (p) => <input {...p} required minLength={2} maxLength={80} autoComplete="organization" value={v.name} onChange={set("name")} className={input} />)}
        {field("slug", t.slug, (p) => (
          <div className="flex items-center rounded-lg border border-line-strong bg-surface transition-colors duration-150 ease-studio focus-within:border-ink">
            <input {...p} required minLength={3} maxLength={40} autoCapitalize="none" autoComplete="off" spellCheck={false} value={v.slug} onChange={set("slug")}
              className="timecode h-11 min-w-0 flex-1 bg-transparent pl-3 text-[16px] text-ink focus-visible:outline-none sm:text-[14px]" />
            <span className="timecode max-w-[55%] truncate pr-3 text-[13px] text-ink-3">.{rootDomain}</span>
          </div>
        ), t.slugHint)}
        {slug ? (
          <div>
            <p className={labelCls}>{t.country}</p>
            <p className="text-[15px]">{country && t.countries[country]}</p>
          </div>
        ) : field("country", t.country, (p) => (
          <select {...p} required value={v.country} onChange={set("country")} className={input}>
            <option value="" disabled />
            <option value="CI">{t.countries.CI}</option>
            <option value="FR">{t.countries.FR}</option>
          </select>
        ), t.countryFinal)}
        {field("contactEmail", t.contactEmail, (p) => <input {...p} type="email" required maxLength={120} autoComplete="email" value={v.contactEmail} onChange={set("contactEmail")} className={input} />, t.contactEmailHint)}
        {field("contactPhone", t.contactPhone, (p) => <input {...p} type="tel" maxLength={24} autoComplete="tel" value={v.contactPhone} onChange={set("contactPhone")} className={`${input} timecode`} />)}
        {field("address", t.address, (p) => <input {...p} maxLength={200} autoComplete="street-address" value={v.address} onChange={set("address")} className={input} />)}
      </div>
      {state.failed && <p role="alert" className="mt-5 text-[13px] text-rec-ink">{t.errors.failed}</p>}
      <StepFooter><SubmitButton className={nextBtn}>{t.next}</SubmitButton></StepFooter>
    </form>
  );
}
