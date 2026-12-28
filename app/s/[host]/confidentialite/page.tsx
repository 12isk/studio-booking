import { Suspense } from "react";
import { StudioLegal } from "@/components/studio-legal";
import { TextPageSkeleton } from "@/components/studio-skeletons";
import { studioPrivacy } from "@/lib/i18n/legal/studio";

export default function StudioPrivacyPage({ params }: PageProps<"/s/[host]/confidentialite">) {
  return <Suspense fallback={<TextPageSkeleton />}><StudioLegal params={params} make={studioPrivacy} /></Suspense>;
}
