import { Suspense, type CSSProperties, type ReactNode } from "react";
import { notFound } from "next/navigation";
import { getStudioByHost } from "@/lib/tenant";
import { decodeHostParam } from "@/lib/host";
import { brandColors, brandOf } from "@/lib/theme";
import { StudioSkeleton } from "@/components/studio-skeletons";

export default function StudioLayout({ children, params }: LayoutProps<"/s/[host]">) {
  return (
    <Suspense fallback={<StudioSkeleton />}>
      <Themed params={params}>{children}</Themed>
    </Suspense>
  );
}

async function Themed({ params, children }: { params: Promise<{ host: string }>; children: ReactNode }) {
  const host = decodeHostParam((await params).host);
  const studio = host ? await getStudioByHost(host) : null;
  if (!studio) notFound();
  return (
    <div
      lang={studio.locale}
      style={brandColors(brandOf(studio), "light") as CSSProperties}
      className="flex min-h-full flex-1 flex-col"
    >
      {children}
    </div>
  );
}
