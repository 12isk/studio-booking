import { Suspense } from "react";
import { StudioLegal } from "@/components/studio-legal";
import { studioPrivacy } from "@/lib/i18n/legal/studio";

export default function StudioPrivacyPage({ params }: PageProps<"/s/[host]/confidentialite">) {
  return <Suspense fallback={<div className="min-h-dvh bg-stone" />}><StudioLegal params={params} make={studioPrivacy} /></Suspense>;
}
