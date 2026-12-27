"use client";
import { useActionState, useId } from "react";
import Link from "next/link";
import { contact, type ContactState } from "@/app/contact-action";
import { fr, type Dictionary } from "@/lib/i18n/fr";

const pill = "inline-flex min-h-[50px] items-center justify-center rounded-full bg-[var(--cta)] px-6 text-[16px] font-medium text-[#08110c] transition-[background-color,scale] duration-300 ease-studio hover:bg-[var(--cta-hover)] active:scale-[0.98] disabled:opacity-60";
// 16px text: anything smaller makes iPhones zoom in on the field.
const field = "w-full rounded-lg border border-[color-mix(in_srgb,var(--ink)_42%,transparent)] bg-transparent px-3.5 text-[16px] text-ink transition-colors duration-150 ease-studio focus-visible:border-ink focus-visible:outline-none";
const label = "mb-1.5 block text-[14px] text-ink-2";
const link = "inline-flex min-h-11 items-center text-ink-2 underline decoration-line underline-offset-4 transition-colors duration-150 ease-studio hover:text-ink";

export const ContactButton = ({ children }: { children: string }) => <a href="#contact" className={pill}>{children}</a>;

export function ContactForm({ t, whatsapp }: { t: Dictionary["landing"]["contact"]; whatsapp: string | null }) {
  const [state, action, pending] = useActionState<ContactState, FormData>(contact, {});
  const id = useId();
  const input = (name: "studio" | "city" | "email" | "phone", o: { type?: string; max: number; auto: string; required?: boolean }) => (
    <div>
      <label htmlFor={`${id}-${name}`} className={label}>{t[name]}</label>
      <input id={`${id}-${name}`} name={name} type={o.type ?? "text"} required={o.required} maxLength={o.max} autoComplete={o.auto} defaultValue={state.typed?.[name]} className={`${field} h-12`} />
    </div>
  );

  return (
    <div className="w-full max-w-[560px] rounded-2xl border border-line bg-[var(--ground)] p-5 text-left sm:p-7">
      {state.result === "sent" ? (
        <div role="status">
          <p className="text-[20px] font-medium leading-[1.3]">{t.sentTitle}</p>
          <p className="mt-2 text-ink-2">{t.sentText}</p>
        </div>
      ) : (
        <form action={action} className="grid gap-4">
          <div className="grid gap-4 sm:grid-cols-2">
            {input("studio", { max: 120, auto: "organization", required: true })}
            {input("city", { max: 120, auto: "address-level2", required: true })}
            {input("email", { type: "email", max: 200, auto: "email", required: true })}
            {input("phone", { type: "tel", max: 40, auto: "tel" })}
          </div>
          <div>
            <label htmlFor={`${id}-message`} className={label}>{t.message}</label>
            <textarea id={`${id}-message`} name="message" rows={3} maxLength={2000} defaultValue={state.typed?.message} className={`${field} block resize-y py-3 leading-[1.5]`} />
          </div>
          {/* A trap for bots: hidden from people, keyboards and screen readers. */}
          <div aria-hidden="true" className="absolute -left-[9999px]"><input name="website" tabIndex={-1} autoComplete="off" /></div>
          {state.result && <p role="alert" className="text-[15px] font-medium">{t.errors[state.result]}</p>}
          <button disabled={pending} className={`${pill} w-full cursor-pointer`}>{pending ? t.sending : t.send}</button>
          <p className="text-[14px] leading-[1.5] text-ink-2">{t.privacy} <Link href="/confidentialite" className="underline underline-offset-4 hover:text-ink">{fr.legal.privacy}</Link></p>
        </form>
      )}
      <div className="mt-4 flex flex-wrap gap-x-6 border-t border-line pt-2 text-[15px]">
        {whatsapp && <a href={whatsapp} target="_blank" rel="noopener noreferrer" className={link}>{t.whatsapp}</a>}
        <Link href="/inscription" className={link}>{t.code}</Link>
      </div>
    </div>
  );
}
