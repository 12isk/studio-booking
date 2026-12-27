import type { CSSProperties } from "react";
import Link from "next/link";
import { whatsappLink } from "@/lib/contact";
import { fr } from "@/lib/i18n/fr";
import { PLATFORM_LEGAL } from "@/lib/legal/platform";
import { MODE_KEY, palettes } from "@/lib/wave/palettes";
import { Logo } from "@/components/logo";
import { SessionPass } from "@/components/session-pass";
import { ContactButton, ContactForm } from "@/components/landing/contact";
import { InlineScript } from "@/components/inline-script";
import { ModeSwitch } from "@/components/landing/mode-switch";
import { Wave } from "@/components/landing/wave";

const t = fr.landing;
const whatsapp = whatsappLink(process.env.NEXT_PUBLIC_CONTACT_WHATSAPP, t.contact.whatsappMessage);

const wrap = "mx-auto w-full max-w-[1240px] px-[max(5vw,16px)]";
const section = "scene py-[clamp(120px,21vh,230px)]";
const duo = "landing-duo grid items-center gap-[clamp(40px,7vw,100px)] min-[820px]:grid-cols-[minmax(0,5fr)_minmax(0,6fr)]";
const h2 = "wave-blend text-[clamp(32px,4.2vw,52px)] font-medium leading-[1.06] tracking-[-0.03em] text-balance";
const footLink = "inline-flex min-h-11 items-center underline-offset-4 transition-colors duration-150 ease-studio hover:text-ink hover:underline sm:min-h-0";

const colours = {
  "--dark-ground": palettes.dark.bg, "--dark-cta": palettes.dark.stops[0], "--dark-cta-hover": palettes.dark.stops[1],
  "--light-ground": palettes.light.bg, "--light-cta": palettes.light.stops[0], "--light-cta-hover": palettes.light.stops[1],
} as CSSProperties;

// The wave's pictures and their labels scroll slower than the text (.drift in globals.css). A picture and its
// labels need the same number. Never on a parent of blended text: that breaks .wave-blend.
const drift = (px: number) => ({ "--drift": `${px}px` }) as CSSProperties;

// Dark unless the visitor chose light here before. Runs before the first paint.
const rememberMode = `try{if(localStorage.getItem("${MODE_KEY}")==="light")document.currentScript.parentElement.dataset.mode="light"}catch(e){}`;

// The empty data-shape boxes are where the particle wave forms each section's picture (lib/wave/engine.ts).
export default function Home() {
  return (
    <div id="landing" className="landing relative isolate flex min-h-dvh flex-col overflow-x-clip" data-mode="dark" style={colours} suppressHydrationWarning>
      <InlineScript code={rememberMode} />
      <Wave />
      <header>
        <div className={`${wrap} flex h-[72px] items-center justify-between gap-3`}>
          <Logo name={fr.app.name} />
          <div className="flex items-center gap-3 sm:gap-5">
            <ModeSwitch label={t.lightMode} />
            <Link href="/connexion" className="inline-flex min-h-11 items-center text-[15px] text-ink-2 transition-colors duration-150 ease-studio hover:text-ink">
              {fr.auth.signIn}
            </Link>
          </div>
        </div>
      </header>

      <main className="text-[17px] leading-[1.6]">
        <section className="flex min-h-[calc(100svh-72px)] flex-col pt-[clamp(24px,6vh,72px)]">
          <div className={wrap}>
            <h1 className="wave-blend rise max-w-[17ch] text-[clamp(38px,6.2vw,76px)] font-medium leading-[1.03] tracking-[-0.035em] text-balance">{t.headline}</h1>
            <p style={{ "--i": 1 } as CSSProperties} className="wave-blend rise mt-[22px] max-w-[34em] text-[18px] text-ink-2">{t.sub}</p>
            <div style={{ "--i": 2 } as CSSProperties} className="rise mt-7"><ContactButton>{t.contact.button}</ContactButton></div>
          </div>
          <div aria-hidden="true" className="wave-only mt-2 min-h-[290px] flex-1 min-[820px]:min-h-[340px]" />
        </section>

        <section className={section}>
          <div className={wrap}>
            <h2 className={`${h2} wave-text`}>{t.stepsTitle}</h2>
            <div data-shape="1" style={drift(60)} className="drift wave-only mt-6 mb-3 h-[150px]" />
            <div className="wave-text wave-dim mt-6"><ol className="wave-blend grid gap-7 min-[820px]:grid-cols-3 min-[820px]:gap-10">
              {t.steps.map((s) => (
                <li key={s.title}>
                  <h3 className="text-[20px] font-medium leading-[1.3]">{s.title}</h3>
                  <p className="mt-2 max-w-[34em] text-ink-2">{s.text}</p>
                </li>
              ))}
            </ol></div>
          </div>
        </section>

        <section className={section}>
          <div className={`${wrap} ${duo}`}>
            <div className="wave-text min-w-0">
              <h2 className={h2}>{t.guestTitle}</h2>
              <div className="wave-dim mt-[18px]"><p className="wave-blend max-w-[34em]">{t.guestText}</p></div>
              <div className="mt-[34px] max-w-[400px]"><SessionPass t={t} /></div>
            </div>
            <div aria-hidden="true" className="wave-only min-w-0">
              <div style={drift(140)} className="wave-blend drift mb-2.5 grid grid-cols-7 text-center text-[13px] text-ink-2">{t.days.map((d) => <span key={d}>{d}</span>)}</div>
              <div data-shape="2" style={drift(140)} className="drift aspect-[7/4.4]" />
            </div>
          </div>
        </section>

        <section className={section}>
          <div className={`${wrap} ${duo}`}>
            <div className="wave-text min-w-0">
              <h2 className={h2}>{t.dayTitle}</h2>
              <div className="wave-dim mt-[18px]"><p className="wave-blend max-w-[34em]">{t.dayText}</p></div>
              <ul className="wave-blend mt-[30px] border-t border-line">
                {t.agenda.map((a) => (
                  <li key={a.time} className="grid grid-cols-[7.8em_minmax(0,1fr)] items-baseline gap-x-3 border-b border-line py-[15px] text-[15px] min-[820px]:grid-cols-[8.2em_minmax(0,1fr)_auto]">
                    <span className="timecode text-[14px]">{a.time}</span>
                    <span>{a.name}</span>
                    <span className="col-start-2 text-[14px] text-ink-2 min-[820px]:col-start-auto">{a.service}</span>
                  </li>
                ))}
              </ul>
            </div>
            <div aria-hidden="true" className="wave-only min-w-0">
              <div data-shape="3" style={drift(140)} className="drift h-[clamp(240px,34vw,400px)]" />
              <div style={drift(140)} className="wave-blend drift timecode mt-2.5 grid grid-cols-[repeat(13,minmax(0,1fr))] text-center text-[13px] text-ink-2">
                {Array.from({ length: 13 }, (_, i) => <span key={i} className={i % 2 ? "max-[819px]:invisible" : ""}>{i + 10}</span>)}
              </div>
            </div>
          </div>
        </section>

        <section className="scene flex min-h-[92svh] flex-col items-center justify-center pt-[clamp(120px,21vh,230px)] pb-[150px] text-center">
          <div data-shape="4" style={drift(60)} className="drift wave-only mb-2 h-[220px] w-full" />
          <div id="contact" className={`${wrap} wave-text flex scroll-mt-10 flex-col items-center`}>
            <h2 className={h2}>{t.endTitle}</h2>
            <div className="wave-dim mt-[18px]"><p className="wave-blend max-w-[34em] text-ink-2">{t.endText}</p></div>
            </div>
          <div className={`${wrap} mt-8 flex justify-center`}><ContactForm t={t.contact} whatsapp={whatsapp} /></div>
        </section>
      </main>

      <footer className="wave-blend border-t border-line text-[14px] text-ink-2">
        <div className={`${wrap} flex flex-col gap-1 pt-[22px] pb-10 sm:flex-row sm:justify-between sm:gap-6`}>
          <span>{t.footer}. {t.sample}</span>
          <span className="flex flex-wrap items-center gap-x-5">
            {PLATFORM_LEGAL && <Link href="/mentions-legales" className={footLink}>{fr.legal.notice}</Link>}
            {PLATFORM_LEGAL && <Link href="/conditions" className={footLink}>{fr.legal.terms}</Link>}
            <Link href="/confidentialite" className={footLink}>{fr.legal.privacy}</Link>
            <span className="timecode">© 2026</span>
          </span>
        </div>
      </footer>
    </div>
  );
}
