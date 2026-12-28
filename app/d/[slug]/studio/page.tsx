import { Suspense } from "react";
import { connection } from "next/server";
import { PageHeader } from "@/components/app-shell";
import { Bone, ButtonBone, Loading, TextBone } from "@/components/skeleton";
import { getStudioContext } from "@/lib/dashboard";
import { createSessionClient } from "@/lib/supabase/server";
import { coverPublicUrl } from "@/lib/studio-page";
import { env, studioUrl } from "@/lib/env";
import { brandOf } from "@/lib/theme";
import { fr } from "@/lib/i18n/fr";
import { BrandingForm } from "./branding-form";
import { StudioPageForm } from "./form";
import { LegalForm } from "./legal-form";

const t = fr.studioPage;

export default function StudioPageSettings({ params }: PageProps<"/d/[slug]/studio">) {
  return (
    <>
      <PageHeader title={t.title} />
      <main className="px-6 py-8 md:px-8">
        <p className="mb-6 max-w-[640px] text-[14px] text-ink-2">{t.hint}</p>
        <Suspense fallback={<Loading>
          <div className="max-w-[640px]">
            <TextBone className="mb-1.5 text-[13px]" width="w-12" /><Bone className="h-11 w-44 rounded-lg" /><TextBone className="mt-1.5 text-[13px]" width="w-64" />
            <TextBone className="mt-8 mb-1.5 text-[13px]" width="w-24" /><Bone className="h-[320px] rounded-xl" />
            <ButtonBone className="mt-6 h-10 max-md:h-11 w-28 rounded-lg" />
            <div className="my-10 border-t border-line" />
            <TextBone className="mb-1.5 text-[13px]" width="w-24" /><Bone className="aspect-[16/9] rounded-xl" />
          </div>
        </Loading>}><Settings params={params} /></Suspense>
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
  const [{ data }, { data: rooms }, { data: legal, error: legalError }] = await Promise.all([
    supabase.from("studios").select("logo_path, primary_color, brand_color_2, brand_angle, locale, tagline, contact_email, cover_path, gallery_paths").eq("id", ctx.studio.id).single(),
    supabase.from("rooms").select("id, name, photo_path").eq("studio_id", ctx.studio.id).eq("is_active", true).order("sort"),
    supabase.from("studios").select("legal_name, legal_form, legal_number, legal_address, legal_director").eq("id", ctx.studio.id).single(),
  ]);
  if (legalError) throw legalError; // an empty form would erase the details on save
  return (
    <div className="max-w-[640px] space-y-10">
      <BrandingForm
        slug={slug} studioId={ctx.studio.id} name={ctx.studio.name} brand={brandOf(data ?? { primary_color: "#111111" })}
        logoPath={data?.logo_path ?? ""} logoUrl={data?.logo_path ? coverPublicUrl(env.supabaseUrl, data.logo_path) : null}
      />
      <div className="border-t border-line" />
      <StudioPageForm
        slug={slug}
        studioId={ctx.studio.id}
        locale={data?.locale === "en" ? "en" : "fr"}
        tagline={data?.tagline ?? ""}
        contactEmail={data?.contact_email ?? ""}
        coverPath={data?.cover_path ?? ""}
        coverUrl={data?.cover_path ? coverPublicUrl(env.supabaseUrl, data.cover_path) : null}
        gallery={(data?.gallery_paths ?? []).map((path) => ({ path, url: coverPublicUrl(env.supabaseUrl, path) }))}
        rooms={(rooms ?? []).map((r) => ({ id: r.id, name: r.name, path: r.photo_path ?? "", url: r.photo_path ? coverPublicUrl(env.supabaseUrl, r.photo_path) : null }))}
        publicUrl={studioUrl(slug)}
      />
      <div className="border-t border-line" />
      <LegalForm slug={slug} country={ctx.studio.country} values={{
        legalName: legal?.legal_name ?? "", legalForm: legal?.legal_form ?? "", legalNumber: legal?.legal_number ?? "",
        legalAddress: legal?.legal_address ?? "", director: legal?.legal_director ?? "",
      }} />
    </div>
  );
}
