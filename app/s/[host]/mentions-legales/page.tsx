import { Suspense } from "react";
import { StudioLegal } from "@/components/studio-legal";
import { studioNotice } from "@/lib/i18n/legal/studio";

export default function StudioNoticePage({ params }: PageProps<"/s/[host]/mentions-legales">) {
  return <Suspense fallback={<div className="min-h-dvh bg-stone" />}><StudioLegal params={params} make={studioNotice} /></Suspense>;
}
