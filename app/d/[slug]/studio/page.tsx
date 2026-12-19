import { Suspense } from "react";
import { connection } from "next/server";
import { PageHeader } from "@/components/app-shell";
import { getStudioContext } from "@/lib/dashboard";
import { createSessionClient } from "@/lib/supabase/server";
import { coverPublicUrl } from "@/lib/studio-page";
import { env } from "@/lib/env";
import { fr } from "@/lib/i18n/fr";
import { BrandingForm } from "./branding-form";
import { StudioPageForm } from "./form";

const t = fr.studioPage;

export default function StudioPageSettings({ params }: PageProps<"/d/[slug]/studio">) {
  return (
    <>
      <PageHeader title={t.title} />
      <main className="px-6 py-8 md:px-8">
        <p className="mb-6 max-w-[640px] text-[14px] text-ink-2">{t.hint}</p>
        <Suspense fallback={null}><Settings params={params} /></Suspense>
      </main>
    </>
  );
}

async function Settings({ params }: { params: Promise<{ slug: string }> }) {
  const { slug } = await params;
  await connection();
  const ctx = await getStudioContext(slug);
  if (ctx.role !== "owner") return <p className="text-[14px] text-ink-2">{t.ownerOnly}</p>;
  const supabase = await createSessionClient();
  const [{ data }, { data: rooms }] = await Promise.all([
    supabase.from("studios").select("logo_path, primary_color, tagline, contact_email, cover_path, gallery_paths").eq("id", ctx.studio.id).single(),
    supabase.from("rooms").select("id, name, photo_path").eq("studio_id", ctx.studio.id).eq("is_active", true).order("sort"),
  ]);
  const appHost = new URL(process.env.NEXT_PUBLIC_APP_URL ?? "http://localhost:3000");
  const publicUrl = `${appHost.protocol}//${slug}.${env.rootDomain}${appHost.port ? `:${appHost.port}` : ""}`;
  return (
    <div className="max-w-[640px] space-y-10">
      <BrandingForm
        slug={slug} studioId={ctx.studio.id} name={ctx.studio.name} color={data?.primary_color ?? "#111111"}
        logoPath={data?.logo_path ?? ""} logoUrl={data?.logo_path ? coverPublicUrl(env.supabaseUrl, data.logo_path) : null}
      />
      <div className="border-t border-line" />
      <StudioPageForm
        slug={slug}
        studioId={ctx.studio.id}
        tagline={data?.tagline ?? ""}
        contactEmail={data?.contact_email ?? ""}
        coverPath={data?.cover_path ?? ""}
        coverUrl={data?.cover_path ? coverPublicUrl(env.supabaseUrl, data.cover_path) : null}
        gallery={(data?.gallery_paths ?? []).map((path) => ({ path, url: coverPublicUrl(env.supabaseUrl, path) }))}
        rooms={(rooms ?? []).map((r) => ({ id: r.id, name: r.name, path: r.photo_path ?? "", url: r.photo_path ? coverPublicUrl(env.supabaseUrl, r.photo_path) : null }))}
        publicUrl={publicUrl}
      />
    </div>
  );
}
