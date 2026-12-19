"use client";
import { useEffect, useLayoutEffect, useRef, useState, type MouseEvent, type ReactNode } from "react";
import { Menu, X } from "lucide-react";
import { fr } from "@/lib/i18n/fr";

const PHONE = "(max-width: 47.99rem)"; // below md
const CALM = "(prefers-reduced-motion: reduce)";
const iconBtn =
  "flex size-11 items-center justify-center rounded-lg text-ink-2 transition-colors duration-150 ease-studio hover:bg-[#ebebea] hover:text-ink md:hidden";

const menuRows = (panel: HTMLElement) => [...panel.querySelectorAll("nav summary, nav a:not(details a)")];

// One sidebar for every width: a fixed column from md up, a drawer behind a menu button below.
// It is rendered once (its counts come from the database), so only its position changes.
//
// Motion: GSAP loads in the background on phones. Until it is there, or under reduced motion, the
// drawer opens and closes at once. `open` is what the user asked for; `shown` stays true while the
// drawer slides out.
export function ShellFrame({ logo, sidebar, children }: { logo: ReactNode; sidebar: ReactNode; children: ReactNode }) {
  const [open, setOpen] = useState(false);
  const [shown, setShown] = useState(false);
  const menuRef = useRef<HTMLButtonElement>(null);
  const closeRef = useRef<HTMLButtonElement>(null);
  const panelRef = useRef<HTMLElement>(null);
  const scrimRef = useRef<HTMLDivElement>(null);
  const gsapRef = useRef<typeof import("gsap").gsap | null>(null);
  const timeline = useRef<gsap.core.Timeline | null>(null);

  useEffect(() => {
    if (!window.matchMedia(PHONE).matches || window.matchMedia(CALM).matches) return;
    // A failed download only means no animation.
    void import("gsap").then((m) => { gsapRef.current = m.gsap; }, () => {});
  }, []);

  const show = () => {
    setOpen(true);
    setShown(true);
    // Reopened while sliding out: come back from wherever the panel is.
    if (timeline.current) slide(true);
  };
  const close = () => {
    setOpen(false);
    if (timeline.current) slide(false);
    else setShown(false);
  };

  // Closing is its own short move: the opening played backwards starts too slowly and feels stuck.
  function slide(opening: boolean) {
    const gsap = gsapRef.current, panel = panelRef.current;
    if (!gsap || !panel) return;
    timeline.current?.kill();
    timeline.current = opening
      ? gsap.timeline({ defaults: { ease: "power4.out" } })
        .to(scrimRef.current, { opacity: 1, duration: 0.3, ease: "none" }, 0)
        .to(panel, { xPercent: 0, duration: 0.45 }, 0)
        .to(menuRows(panel), { x: 0, opacity: 1, duration: 0.35, stagger: 0.025 }, 0.1)
      : gsap.timeline({ onComplete: () => setShown(false) })
        .to(scrimRef.current, { opacity: 0, duration: 0.2, ease: "none" }, 0)
        .to(panel, { xPercent: -105, duration: 0.2, ease: "power1.in" }, 0);
  }

  // Before paint, so the drawer never flashes in place.
  useLayoutEffect(() => {
    const gsap = gsapRef.current, panel = panelRef.current;
    if (!shown || !gsap || !panel || window.matchMedia(CALM).matches) return;
    const rows = menuRows(panel);
    gsap.set(scrimRef.current, { opacity: 0 });
    gsap.set(panel, { xPercent: -105 });
    gsap.set(rows, { x: -12, opacity: 0 });
    slide(true);
    return () => {
      timeline.current?.kill();
      timeline.current = null;
      gsap.set([panel, ...rows], { clearProps: "transform,opacity" });
    };
  }, [shown]);

  useEffect(() => {
    if (!open) return;
    const menu = menuRef.current;
    const onKey = (e: KeyboardEvent) => { if (e.key === "Escape") closeRef.current?.click(); };
    // Turning the phone can cross md, where the drawer is a plain column again.
    const phone = window.matchMedia(PHONE);
    const onWidth = () => { setOpen(false); setShown(false); };
    const overflow = document.body.style.overflow;
    document.body.style.overflow = "hidden";
    closeRef.current?.focus();
    document.addEventListener("keydown", onKey);
    phone.addEventListener("change", onWidth);
    return () => {
      document.body.style.overflow = overflow;
      document.removeEventListener("keydown", onKey);
      phone.removeEventListener("change", onWidth);
      menu?.focus();
    };
  }, [open]);

  const closeOnLink = (e: MouseEvent) => { if (open && (e.target as Element).closest("a")) close(); };

  return (
    <div className="flex min-h-dvh flex-col bg-[#f4f4f3] md:flex-row">
      <div inert={open} className="sticky top-0 z-20 flex h-14 shrink-0 items-center justify-between bg-[#f4f4f3] pl-4 pr-2 md:hidden">
        {logo}
        <button ref={menuRef} type="button" aria-label={fr.shell.openMenu} aria-expanded={open} aria-controls="app-sidebar" onClick={show} className={iconBtn}>
          <Menu size={16} strokeWidth={1.5} />
        </button>
      </div>

      {shown && <div ref={scrimRef} aria-hidden="true" onClick={close} className={`fixed inset-0 z-30 bg-black/40 md:hidden ${open ? "" : "pointer-events-none"}`} />}
      <aside ref={panelRef} id="app-sidebar" inert={shown && !open} onClick={closeOnLink}
        className={`w-[256px] shrink-0 flex-col py-4 max-md:fixed max-md:inset-y-2 max-md:left-2 max-md:z-40 max-md:w-[min(304px,calc(100vw-56px))] max-md:overflow-y-auto max-md:overscroll-contain max-md:rounded-2xl max-md:border max-md:border-line max-md:bg-[#f4f4f3] max-md:px-2 max-md:pt-0 md:sticky md:top-0 md:flex md:h-dvh md:px-4 ${shown ? "flex" : "hidden"}`}>
        <div className="flex items-center justify-between max-md:h-12 max-md:shrink-0">
          {logo}
          <button ref={closeRef} type="button" aria-label={fr.shell.closeMenu} onClick={close} className={iconBtn}>
            <X size={16} strokeWidth={1.5} />
          </button>
        </div>
        {sidebar}
      </aside>

      <div inert={open} className="flex min-w-0 flex-1 p-2 max-md:pt-0 md:pl-0">
        <div className="flex min-w-0 flex-1 flex-col rounded-2xl border border-line bg-surface">{children}</div>
      </div>
    </div>
  );
}
