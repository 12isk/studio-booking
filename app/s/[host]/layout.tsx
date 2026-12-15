import { Suspense, type CSSProperties, type ReactNode } from "react";
import { notFound } from "next/navigation";
import { getStudioByHost } from "@/lib/tenant";
import { themeStyle } from "@/lib/theme";

export default function StudioLayout({ children, params }: LayoutProps<"/s/[host]">) {
  return (
    <Suspense fallback={null}>
      <Themed params={params}>{children}</Themed>
    </Suspense>
  );
}

async function Themed({ params, children }: { params: Promise<{ host: string }>; children: ReactNode }) {
  const studio = await getStudioByHost(decodeURIComponent((await params).host));
  if (!studio) notFound();
  return (
    <div
      lang={studio.locale}
      style={themeStyle(studio.primary_color, studio.accent_color) as CSSProperties}
      className="flex min-h-full flex-1 flex-col"
    >
      {children}
    </div>
  );
}
