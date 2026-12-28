import type { CSSProperties } from "react";
import type { Metadata } from "next";
import { appUrl } from "@/lib/app-url";
import { platformFooter } from "@/lib/footer";
import { fr } from "@/lib/i18n/fr";
import { PLATFORM_LEGAL } from "@/lib/legal/platform";
import { DIGITS_ASPECT } from "@/lib/wave/digits";
import { Logo } from "@/components/logo";
import { LostLinks } from "@/components/lost-links";
import { SiteFooter } from "@/components/site-footer";
import { LandingFrame } from "@/components/landing/frame";
import { LazyModeSwitch, LazyWave } from "@/components/landing/lazy";

const t = fr.notFound;
export const metadata: Metadata = { title: `${t.title} · ${fr.app.name}` };

const wrap = "mx-auto w-full max-w-[1240px] px-[max(5vw,16px)]";
const digits = { "--ratio": DIGITS_ASPECT } as CSSProperties;

// Every wrong address except those on a live studio's site (app/s/[host]/not-found.tsx). An unknown studio's
// address lands here too, so the links are full URLs: "/" would lead back to the same missing studio.
export default function NotFound() {
  const home = appUrl();
  const footer = platformFooter(PLATFORM_LEGAL !== null);
  const full = <T extends { href?: string }>(l: T): T => ({ ...l, href: l.href?.startsWith("/") ? home + l.href : l.href });
  return (
    <LandingFrame>
      <LazyWave digits />
      <div className="flex min-h-svh flex-col">
        <header className={`${wrap} flex h-[72px] items-center justify-between gap-3`}>
          <a href={home}><Logo name={fr.app.name} /></a>
          <LazyModeSwitch label={fr.landing.lightMode} />
        </header>
        <main className={`${wrap} flex flex-1 flex-col pb-8 md:pb-12`}>
          {/* The grains gather into the digits here, flush left; their lines run on to the edges of the screen. */}
          <div className="flex flex-1 items-center py-[clamp(28px,6vh,72px)]">
            <div data-shape="5" aria-hidden="true" style={digits} className="wave-only aspect-[var(--ratio)] w-[calc(0.85*min(106%,945px,max(300px,(100svh-450px)*var(--ratio))))]" />
            <p aria-hidden="true" className="no-wave-only -ml-[0.04em] font-[Helvetica_Neue,Helvetica,Arial,sans-serif] text-[clamp(128px,30vw,374px)] font-black leading-[0.8] tracking-[-0.07em]">404</p>
          </div>
          <div className="grid grid-cols-1 gap-9 md:grid-cols-12 md:items-end md:gap-8">
            <h1 className="wave-blend rise max-w-[19ch] text-[clamp(34px,4.7vw,64px)] font-semibold leading-[1.0] tracking-[-0.05em] [text-wrap:pretty] md:col-span-7">
              {t.headline} <span className="text-ink-2">{t.text}</span>
            </h1>
            <LostLinks className="wave-blend rise md:col-span-4 md:col-start-9" links={[
              { label: t.home, href: home }, { label: t.studios, href: `${home}/d` }, { label: fr.landing.contact.button, href: `${home}/#contact` },
            ]} />
          </div>
        </main>
      </div>
      <SiteFooter {...footer} columns={footer.columns.map((c) => ({ ...c, links: c.links.map(full) }))} small={footer.small.map(full)} wrap={wrap} className="landing-footer" />
    </LandingFrame>
  );
}
