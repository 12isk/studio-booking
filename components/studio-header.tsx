import Link from "next/link";
import type { ReactNode } from "react";

// Shared by the public studio pages (home, booking). The brand colour appears only as the dot.
// The hairline shows once the page has scrolled (StudioMotion sets data-scrolled; without JS it always shows).

/** The one black pill action of the public studio pages. */
export const pillCls =
  "inline-flex shrink-0 items-center justify-center rounded-full bg-[#080808] font-medium tracking-[-0.01em] text-white transition-[background-color,transform] duration-150 ease-studio hover:bg-[#1d1d1d] active:scale-[0.99] disabled:opacity-60 focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-[#080808]";

export function BookLink({ className, children }: { className: string; children: ReactNode }) {
  return <Link href="/reserver" className={`${pillCls} ${className}`}>{children}</Link>;
}

/** Quiet outlined pill, next to the black one: where a guest finds a booking they already made. */
export function LookupLink({ className, children }: { className: string; children: ReactNode }) {
  return (
    <Link href="/mes-reservations" className={`shrink-0 items-center justify-center rounded-full border border-black/15 font-medium tracking-[-0.01em] transition-[background-color,border-color,transform] duration-150 ease-studio hover:border-black/30 hover:bg-black/[0.04] active:scale-[0.99] focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-[#080808] ${className}`}>
      {children}
    </Link>
  );
}

export function StudioHeader({ name, book, lookup }: { name: string; book?: string; lookup?: string }) {
  return (
    <header data-header className="sticky top-0 z-30 border-b border-black/[0.08] bg-stone/85 backdrop-blur-md transition-colors duration-300 ease-studio [html.lenis_&:not([data-scrolled])]:border-transparent">
      <div className="mx-auto flex h-14 w-full max-w-[1080px] items-center justify-between gap-4 px-5 md:px-10">
        <Link href="/" className="flex min-w-0 items-center gap-2 text-[14px] tracking-[-0.01em] transition-colors duration-150 ease-studio hover:text-ink-2">
          <span aria-hidden="true" className="size-2 shrink-0 rounded-full bg-brand" />
          <span className="truncate">{name}</span>
        </Link>
        {(lookup || book) && (
          <div className="flex shrink-0 items-center gap-2">
            {/* With both buttons a phone has no room left for the studio name: there the page shows this link itself. */}
            {lookup && <LookupLink className={`h-8 px-3.5 text-[14px] ${book ? "hidden sm:inline-flex" : "inline-flex"}`}>{lookup}</LookupLink>}
            {book && <BookLink className="h-8 px-3.5 text-[14px]">{book}</BookLink>}
          </div>
        )}
      </div>
    </header>
  );
}
