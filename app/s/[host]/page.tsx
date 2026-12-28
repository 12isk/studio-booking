import { Suspense } from "react";
import type { Metadata } from "next";
import { notFound } from "next/navigation";
import { connection } from "next/server";
import { StudioHome } from "@/components/studio-home";
import { HomeSkeleton } from "@/components/studio-skeletons";
import { decodeHostParam } from "@/lib/host";
import { loadCatalog } from "@/lib/public-booking";
import { getStudioByHost } from "@/lib/tenant";

export async function generateMetadata({ params }: PageProps<"/s/[host]">): Promise<Metadata> {
  const host = decodeHostParam((await params).host);
  const studio = host ? await getStudioByHost(host) : null;
  return { title: studio?.name ?? "Studio", description: studio?.tagline ?? undefined };
}

export default function StudioHomePage({ params }: PageProps<"/s/[host]">) {
  return (
    <>
      <Suspense fallback={<HomeSkeleton />}>
        <Home params={params} />
      </Suspense>
      {/* Tells Next the page renders per request on purpose, so generateMetadata (which reads params) may stream. */}
      <Suspense fallback={null}><RequestTime /></Suspense>
    </>
  );
}

async function RequestTime() {
  await connection();
  return null;
}

async function Home({ params }: { params: Promise<{ host: string }> }) {
  const host = decodeHostParam((await params).host);
  const cat = host ? await loadCatalog(host) : null;
  if (!cat) notFound();
  return <StudioHome studio={cat.studio} rooms={cat.rooms} offerings={cat.offerings} hours={cat.hours} />;
}
