import { Suspense } from "react";
import { StudioLegal } from "@/components/studio-legal";
import { TextPageSkeleton } from "@/components/studio-skeletons";
import { studioNotice } from "@/lib/i18n/legal/studio";

export default function StudioNoticePage({ params }: PageProps<"/s/[host]/mentions-legales">) {
  return <Suspense fallback={<TextPageSkeleton />}><StudioLegal params={params} make={studioNotice} /></Suspense>;
}
