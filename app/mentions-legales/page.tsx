import type { Metadata } from "next";
import { notFound } from "next/navigation";
import { PlatformLegal } from "@/components/platform-legal";
import { fr } from "@/lib/i18n/fr";
import { platformNotice } from "@/lib/i18n/legal/platform";
import { PLATFORM_LEGAL } from "@/lib/legal/platform";

export const metadata: Metadata = { title: `${fr.legal.notice} · ${fr.app.name}` };

export default function NoticePage() {
  if (!PLATFORM_LEGAL) notFound();
  return <PlatformLegal doc={platformNotice(PLATFORM_LEGAL)} />;
}
