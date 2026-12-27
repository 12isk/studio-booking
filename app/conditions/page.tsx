import type { Metadata } from "next";
import { notFound } from "next/navigation";
import { PlatformLegal } from "@/components/platform-legal";
import { fr } from "@/lib/i18n/fr";
import { platformTerms } from "@/lib/i18n/legal/platform";
import { PLATFORM_LEGAL } from "@/lib/legal/platform";

export const metadata: Metadata = { title: `${fr.legal.terms} · ${fr.app.name}` };

export default function TermsPage() {
  if (!PLATFORM_LEGAL) notFound();
  return <PlatformLegal doc={platformTerms(PLATFORM_LEGAL)} />;
}
