import Link from "next/link";
import type { ReactNode } from "react";
import { coverPublicUrl } from "@/lib/studio-page";

// Shared by the public studio pages (home, booking). The brand colour is on the buttons, and on the dot, which a logo replaces.
// The hairline shows once the page has scrolled (StudioMotion sets data-scrolled; without JS it always shows).

/** The main action of the public studio pages, in the studio's colour (lib/theme.ts keeps it readable). */
export const pillCls =
  "inline-flex shrink-0 items-center justify-center rounded-full brand-fill font-medium tracking-[-0.01em] transition-[background-color,transform] duration-150 ease-studio hover:brand-fill-hover active:scale-[0.99] disabled:opacity-60 focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-[#080808]";

/** dangerBtn (form-bits) in the public pages' pill shape. */
export const dangerPill =
  "inline-flex h-11 shrink-0 items-center justify-center rounded-full bg-danger px-5 text-[14px] font-medium tracking-[-0.01em] text-on-danger transition-[background-color,transform] duration-150 ease-studio hover:bg-danger-hover active:scale-[0.99] disabled:opacity-60 focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-[#080808]";

export function BookLink({ className, children }: { className: string; children: ReactNode }) {
  return <Link href="/reserver" className={`${pillCls} ${className}`}>{children}</Link>;
}

/** Quiet outlined pill, next to the main one: where a guest finds a booking they already made. */
export function LookupLink({ className, children }: { className: string; children: ReactNode }) {
  return (
    <Link href="/mes-reservations" className={`shrink-0 items-center justify-center rounded-full border border-black/15 font-medium tracking-[-0.01em] transition-[background-color,border-color,transform] duration-150 ease-studio hover:border-black/30 hover:bg-black/[0.04] active:scale-[0.99] focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-[#080808] ${className}`}>
      {children}
    </Link>
  );
}

/** The studio's logo, or a dot in its colour. Decorative: the name is always written next to it. */
export function StudioMark({ logoUrl }: { logoUrl: string | null }) {
  return logoUrl
    // eslint-disable-next-line @next/next/no-img-element -- already shrunk to 256 px at upload, width unknown
    ? <img src={logoUrl} alt="" className="h-6 w-auto max-w-[120px] shrink-0 object-contain" />
    : <span aria-hidden="true" className="size-2 shrink-0 rounded-full bg-brand" />;
}

export function StudioHeader({ studio, book, lookup }: { studio: { name: string; logo_path: string | null }; book?: string; lookup?: string }) {
  return (
    <header data-header className="sticky top-0 z-30 border-b border-black/[0.08] bg-stone/85 backdrop-blur-md transition-colors duration-300 ease-studio [html.lenis_&:not([data-scrolled])]:border-transparent">
      <div className="mx-auto flex h-14 w-full max-w-[1080px] items-center justify-between gap-4 px-5 md:px-10">
        <Link href="/" className="flex min-w-0 items-center gap-2 text-[14px] tracking-[-0.01em] transition-colors duration-150 ease-studio hover:text-ink-2">
          <StudioMark logoUrl={studio.logo_path ? coverPublicUrl(process.env.NEXT_PUBLIC_SUPABASE_URL!, studio.logo_path) : null} />
          <span className="truncate">{studio.name}</span>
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
