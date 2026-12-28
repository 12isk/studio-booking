"use client";
import { useEffect, useRef, useState, type ComponentProps } from "react";
import { createPortal, useFormStatus } from "react-dom";
import { useLinkStatus } from "next/link";
import { LOADING } from "@/lib/i18n/loading";

const QUICK = 120; // ms: an answer faster than this needs no announcement, and no spinner on a link

/** A spinner over its parent, whose own content is hidden but keeps its place (.wait in globals.css).
 *  Screen readers hear it in the language of the page, from outside the button or link. */
function Wait({ late = false, area }: { late?: boolean; area?: string }) {
  const ref = useRef<HTMLSpanElement>(null);
  const [lang, setLang] = useState<keyof typeof LOADING | null>(null);
  useEffect(() => {
    const timer = setTimeout(() => setLang(ref.current?.closest<HTMLElement>("[lang]")?.lang === "en" ? "en" : "fr"), QUICK);
    return () => clearTimeout(timer);
  }, []);
  return (
    <>
      <span ref={ref} aria-hidden="true" data-area={area} className={late && !lang ? "hidden" : "wait"} />
      {createPortal(<span role="status" lang={lang ?? undefined} className="sr-only">{lang && LOADING[lang]}</span>, document.body)}
    </>
  );
}

/** A button that shows it is working and can't be pressed twice. */
export function WaitButton({ pending, disabled, children, ...rest }: ComponentProps<"button"> & { pending: boolean }) {
  return (
    <button {...rest} disabled={disabled || pending} aria-busy={pending || undefined}>
      {children}{pending && <Wait />}
    </button>
  );
}

/** The submit button of a form with a server action: pending while its own form is sent. */
export function SubmitButton(props: ComponentProps<"button">) {
  return <WaitButton {...props} pending={useFormStatus().pending} />;
}

/** Inside a <Link>: a spinner over the element around it while the next page is on its way. Needed where only the
 *  search parameters change: React then keeps the old content and shows no fallback. `area` also swaps the `.swap`
 *  content around the link for its skeleton (globals.css). */
export function LinkWait({ area }: { area?: "day" | "week" | "slots" }) {
  return useLinkStatus().pending ? <Wait late area={area} /> : null;
}
