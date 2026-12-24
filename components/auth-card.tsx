import Link from "next/link";
import { Logo } from "@/components/logo";
import { ThemeSwitch } from "@/components/theme-switch";
import { fr } from "@/lib/i18n/fr";

/** The staff sign-in frame: logo, then one card. Shared by sign-in and the password pages. */
export function AuthCard({ title, subtitle, children }: { title: string; subtitle: string; children: React.ReactNode }) {
  return (
    <div className="app flex min-h-dvh flex-col bg-stone">
      <header className="mx-auto flex h-16 w-full max-w-[1280px] items-center justify-between px-6 md:px-10">
        <Link href="/" className="rounded-md"><Logo name={fr.app.name} /></Link>
        <ThemeSwitch />
      </header>
      <main className="flex flex-1 items-start justify-center px-6 pt-12 pb-24 md:items-center md:pt-0">
        <div className="rise w-full max-w-[400px] rounded-2xl border border-line bg-surface p-8 shadow-[0_8px_24px_rgb(0_0_0/0.06)]">
          <h1 className="text-[24px] font-medium leading-tight tracking-[-0.01em]">{title}</h1>
          <p className="mt-1 mb-8 text-[14px] text-ink-3">{subtitle}</p>
          {children}
        </div>
      </main>
    </div>
  );
}

export const authInput =
  "h-10 w-full rounded-lg border border-line-strong bg-surface px-3 text-[15px] text-ink placeholder:text-ink-3 transition-colors duration-150 ease-studio hover:border-ink-3 focus-visible:border-ink focus-visible:outline-none";
export const authLabel = "mb-1.5 block text-[13px] font-medium text-ink-2";
export const authPrimary =
  "h-10 w-full rounded-lg bg-brand text-[15px] font-medium text-brand-fg transition-[background-color,transform] duration-150 ease-studio hover:bg-brand-hover active:scale-[0.99] disabled:opacity-60";
export const authLink = "text-[13px] text-ink-2 underline-offset-4 transition-colors duration-150 ease-studio hover:text-ink hover:underline";
