import { Suspense } from "react";
import { notFound, redirect } from "next/navigation";
import { HoursEditor } from "@/app/d/[slug]/horaires/editor";
import { RulesEditor } from "@/app/d/[slug]/regles/editor";
import { RoomsEditor } from "@/app/d/[slug]/salles/editor";
import { BrandingForm } from "@/app/d/[slug]/studio/branding-form";
import { StepFooter, StepFrame, WizardShell, nextBtn } from "@/components/wizard-shell";
import { STEPS, isStep, stepIndex, type Step } from "@/lib/onboarding";
import { coverPublicUrl } from "@/lib/studio-page";
import { createSessionClient } from "@/lib/supabase/server";
import { env } from "@/lib/env";
import { fr } from "@/lib/i18n/fr";
import { completeStep } from "../../actions";
import { StudioForm } from "../../studio-form";
import { getDraft } from "../draft";

type Props = PageProps<"/onboarding/[slug]/[etape]">;
const t = fr.onboarding;

export default function StepPage({ params, searchParams }: Props) {
  return (
    <WizardShell>
      <Suspense fallback={null}><CurrentStep params={params} searchParams={searchParams} /></Suspense>
    </WizardShell>
  );
}

async function CurrentStep({ params, searchParams }: Pick<Props, "params" | "searchParams">) {
  const { slug, etape } = await params;
  if (!isStep(etape)) notFound();
  const studio = await getDraft(slug);
  if (stepIndex(etape) > stepIndex(studio.step)) redirect(`/onboarding/${slug}/${studio.step}`);
  const missing = (await searchParams).manque === "1";
  const previous = STEPS[stepIndex(etape) - 1];
  const step: StepProps = { slug, studio, step: etape, missing, back: previous && `/onboarding/${slug}/${previous}` };
  return <StepFrame step={etape}><StepBody {...step} /></StepFrame>;
}

type StepProps = { slug: string; studio: Awaited<ReturnType<typeof getDraft>>; step: Step; back?: string; missing: boolean };

function StepBody(p: StepProps) {
  switch (p.step) {
    case "studio": return <IdentityStep {...p} />;
    case "image": return <BrandingStep {...p} />;
    case "salles": return <><RoomsEditor slug={p.slug} studioId={p.studio.id} owner /><ContinueFooter {...p} /></>;
    case "horaires": return <HoursEditor slug={p.slug} studioId={p.studio.id} wizard={p.back} />;
    case "regles": return <RulesEditor slug={p.slug} studioId={p.studio.id} wizard={p.back} />;
    default: return <ContinueFooter {...p} />;
  }
}

async function IdentityStep({ slug, studio }: StepProps) {
  const { data, error } = await (await createSessionClient()).from("studios")
    .select("contact_email, contact_phone, address").eq("id", studio.id).single();
  if (error) throw new Error(`studio: ${error.message}`);
  return (
    <StudioForm slug={slug} rootDomain={env.rootDomain} initial={{
      name: studio.name, slug, country: studio.country, contactEmail: data.contact_email ?? "", contactPhone: data.contact_phone ?? "", address: data.address ?? "",
    }} />
  );
}

async function BrandingStep({ slug, studio, back }: StepProps) {
  const { data, error } = await (await createSessionClient()).from("studios").select("logo_path, primary_color").eq("id", studio.id).single();
  if (error) throw new Error(`studio: ${error.message}`);
  return (
    <BrandingForm slug={slug} studioId={studio.id} name={studio.name} color={data.primary_color} wizard={back}
      logoPath={data.logo_path ?? ""} logoUrl={data.logo_path ? coverPublicUrl(env.supabaseUrl, data.logo_path) : null} />
  );
}

/** For steps made of lists, where each item is saved on its own: « Continuer » only checks and moves on. */
function ContinueFooter({ slug, step, back, missing }: StepProps) {
  const note = missing && step in t.missing ? t.missing[step as keyof typeof t.missing] : null;
  return (
    <form action={completeStep.bind(null, slug, step)}>
      {note && <p role="alert" className="mt-6 text-[13px] text-rec-ink">{note}</p>}
      <StepFooter back={back}><button className={nextBtn}>{t.next}</button></StepFooter>
    </form>
  );
}
