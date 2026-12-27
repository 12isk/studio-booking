import Link from "next/link";
import { LegalPage } from "@/components/legal-page";
import { Logo } from "@/components/logo";
import { SiteFooter } from "@/components/site-footer";
import { platformFooter } from "@/lib/footer";
import { PLATFORM_LEGAL } from "@/lib/legal/platform";
import { ThemeSwitch } from "@/components/theme-switch";
import { fr } from "@/lib/i18n/fr";
import type { LegalDoc } from "@/lib/i18n/legal/types";

/** Studio Booking's own legal pages: the app's frame, light or dark. */
export function PlatformLegal({ doc }: { doc: LegalDoc }) {
  return (
    <div className="app flex min-h-dvh flex-col bg-stone text-ink">
      <header className="mx-auto flex h-16 w-full max-w-[1080px] items-center justify-between px-5 md:px-10">
        <Link href="/" className="rounded-md"><Logo name={fr.app.name} /></Link>
        <ThemeSwitch />
      </header>
      <LegalPage doc={doc} locale="fr" />
      <SiteFooter {...platformFooter(PLATFORM_LEGAL !== null)} />
    </div>
  );
}
