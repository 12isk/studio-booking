import type { Metadata } from "next";
import { PlatformLegal } from "@/components/platform-legal";
import { fr } from "@/lib/i18n/fr";
import { platformPrivacy } from "@/lib/i18n/legal/platform";
import { PLATFORM_LEGAL } from "@/lib/legal/platform";

export const metadata: Metadata = { title: `${fr.legal.privacy} · ${fr.app.name}` };

export default function PrivacyPage() {
  return <PlatformLegal doc={platformPrivacy(PLATFORM_LEGAL)} />;
}
