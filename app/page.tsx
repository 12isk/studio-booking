import type { CSSProperties } from "react";
import Link from "next/link";
import { fr } from "@/lib/i18n/fr";
import { Logo } from "@/components/logo";
import { SessionPass } from "@/components/session-pass";

const t = fr.landing;

export default function Home() {
  return (
    <div className="flex min-h-dvh flex-col bg-stone">
      <header className="border-b border-line">
        <div className="mx-auto flex h-16 w-full max-w-[1280px] items-center justify-between px-6 md:px-10">
          <Logo name={fr.app.name} />
          <Link
            href="/connexion"
            className="inline-flex h-9 items-center rounded-lg px-3 text-[14px] text-ink-2 transition-colors duration-150 ease-studio hover:bg-stone-deep hover:text-ink"
          >
            {fr.auth.signIn}
          </Link>
        </div>
      </header>

      <main className="flex flex-1 flex-col">
        <section className="mx-auto flex w-full max-w-[1280px] flex-col items-center px-6 pt-16 text-center md:px-10 md:pt-24">
          <h1 className="rise max-w-[20ch] text-[40px] font-medium leading-[1.04] tracking-[-0.03em] text-balance md:text-[68px]">
            {t.headline}
          </h1>
          <p style={{ "--i": 1 } as CSSProperties} className="rise mt-6 max-w-[36rem] text-[17px] leading-[28px] text-ink-2 md:text-[18px]">{t.sub}</p>
          <div style={{ "--i": 2 } as CSSProperties} className="rise mt-8 flex flex-wrap items-center justify-center gap-3">
            <Link
              href="/connexion"
              className="inline-flex h-11 items-center rounded-lg bg-ink px-5 text-[15px] font-medium text-white transition-colors duration-150 ease-studio hover:bg-[#2b2b2b]"
            >
              {fr.auth.signIn}
            </Link>
            <Link
              href="/inscription"
              className="inline-flex h-11 items-center rounded-lg border border-line-strong bg-surface px-5 text-[15px] font-medium text-ink transition-colors duration-150 ease-studio hover:bg-raised"
            >
              {t.createStudio}
            </Link>
          </div>
          <ul style={{ "--i": 3 } as CSSProperties} className="rise mt-10 flex flex-wrap items-center justify-center gap-x-6 gap-y-2 text-[14px] text-ink-2">
            {[t.factPay, t.factMarkets, t.factPayout].map((f, i) => (
              <li key={f} className="flex items-center gap-6">
                {i > 0 && <span aria-hidden="true" className="hidden h-4 w-px bg-line-strong sm:block" />}
                {f}
              </li>
            ))}
          </ul>
        </section>

        {/* The pass stands on a floor that darkens from stone to graphite, like a lit desk at night. */}
        <section className="relative mt-12 flex flex-1 justify-center px-6 pb-20 md:mt-16">
          <div aria-hidden="true" className="absolute inset-x-0 top-[45%] bottom-0 bg-[linear-gradient(180deg,#eaeae7_0%,#8d8d89_22%,#3a3a38_60%,#1c1c1b_100%)]" />
          <div aria-hidden="true" className="absolute bottom-10 left-1/2 h-10 w-[420px] max-w-[80%] -translate-x-1/2 rounded-[50%] bg-black/40 blur-2xl" />
          <div className="relative w-full max-w-[460px] -rotate-[1.5deg]">
            <div className="ticket-in [animation-delay:400ms]"><SessionPass t={t} /></div>
          </div>
        </section>
      </main>

      <footer className="bg-[#1c1c1b] text-[13px] text-[#a1a1a6]">
        <div className="mx-auto flex w-full max-w-[1280px] flex-col gap-1 px-6 py-4 sm:h-14 sm:flex-row sm:items-center sm:justify-between sm:py-0 md:px-10">
          <span>{t.footer}</span>
          <span className="timecode">© 2026</span>
        </div>
      </footer>
    </div>
  );
}
