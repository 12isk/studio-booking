import { Suspense } from "react";
import type { Metadata } from "next";
import { notFound } from "next/navigation";
import { connection } from "next/server";
import { decodeHostParam } from "@/lib/host";
import { getDictionary } from "@/lib/i18n";
import { getStudioByHost } from "@/lib/tenant";
import { TextPageSkeleton } from "@/components/studio-skeletons";

export async function generateMetadata({ params }: PageProps<"/s/[host]/[...rest]">): Promise<Metadata> {
  const host = decodeHostParam((await params).host);
  const studio = host ? await getStudioByHost(host) : null;
  const { title } = getDictionary(studio?.locale).notFound;
  return { title: studio ? `${title} · ${studio.name}` : title };
}

// Any address a studio's site doesn't have. Without this route Next would show the app's own 404 page.
export default function UnknownStudioPage() {
  return <Suspense fallback={<TextPageSkeleton />}><Missing /></Suspense>;
}

async function Missing() {
  await connection(); // per request on purpose, so generateMetadata (which reads params) may stream
  return notFound();
}
