"use client";
import { useId, useLayoutEffect, useRef, type MouseEvent } from "react";
import Link from "next/link";
import { KeyRound, Mail, MessageCircle } from "lucide-react";
import type { ContactLinks } from "@/lib/contact";
import type { Dictionary } from "@/lib/i18n/fr";

const option = "mt-2.5 flex min-h-11 w-full items-center gap-4 rounded-xl border border-line px-4 py-3.5 text-left text-[15px] leading-[1.4] text-ink-2 transition-colors duration-150 ease-studio hover:border-ink";
const icon = "size-5 shrink-0 text-ink";

// A plain link until JavaScript runs; then it opens a panel with the ways to get in touch.
export function Contact({ t, links }: { t: Dictionary["landing"]["contact"]; links: ContactLinks }) {
  const title = useId();
  const button = useRef<HTMLAnchorElement>(null);
  const dialog = useRef<HTMLDialogElement>(null);

  // Leaving the page only hides it, so an open panel would still be open on the way back.
  useLayoutEffect(() => {
    const el = dialog.current;
    return () => el?.close();
  }, []);

  const open = (e: MouseEvent) => {
    if (e.metaKey || e.ctrlKey || e.shiftKey || !dialog.current) return;
    e.preventDefault();
    dialog.current.showModal();
  };
  const close = () => dialog.current?.close();

  return (
    <>
      <a
        ref={button} href={links.fallback} onClick={open} aria-haspopup="dialog"
        className="inline-flex min-h-[50px] items-center rounded-full bg-[var(--cta)] px-6 text-[16px] font-medium text-[#08110c] transition-[background-color,scale] duration-300 ease-studio hover:bg-[var(--cta-hover)] active:scale-[0.98]"
      >
        {t.button}
      </a>
      <dialog
        ref={dialog} aria-labelledby={title} data-lenis-prevent
        onClick={(e) => { if (e.target === dialog.current) close(); }}
        onClose={() => button.current?.focus({ preventScroll: true })}
        className="landing-panel m-auto w-[min(420px,calc(100vw-24px))] rounded-2xl border border-line bg-[var(--ground)] text-left text-ink shadow-[0_30px_80px_-20px_rgb(0_0_0/0.6)] backdrop:bg-black/50 max-sm:mb-3"
      >
        <div className="p-6">
          <h3 id={title} className="mb-4 text-[20px] font-medium leading-[1.3]">{t.title}</h3>
          {links.whatsapp && (
            <a href={links.whatsapp} target="_blank" rel="noopener noreferrer" className={option}>
              <MessageCircle className={icon} strokeWidth={1.5} aria-hidden="true" />
              <span><span className="block text-[17px] font-medium text-ink">{t.whatsapp}</span>{t.whatsappHint}</span>
            </a>
          )}
          {links.email && (
            <a href={links.email.href} className={option}>
              <Mail className={icon} strokeWidth={1.5} aria-hidden="true" />
              <span className="min-w-0"><span className="block text-[17px] font-medium text-ink">{t.email}</span><span className="break-all">{links.email.address}</span></span>
            </a>
          )}
          <Link href="/inscription" className={option}>
            <KeyRound className={icon} strokeWidth={1.5} aria-hidden="true" />
            <span><span className="block text-[17px] font-medium text-ink">{t.code}</span>{t.codeHint}</span>
          </Link>
          <button type="button" onClick={close} className="mt-3 min-h-11 cursor-pointer text-[15px] text-ink-2 hover:text-ink">{t.close}</button>
        </div>
      </dialog>
    </>
  );
}
