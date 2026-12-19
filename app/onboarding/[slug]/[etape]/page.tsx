import { Suspense } from "react";
import { notFound, redirect } from "next/navigation";
import { StepFooter, StepFrame, WizardShell, nextBtn } from "@/components/wizard-shell";
import { STEPS, isStep, stepIndex, type Step } from "@/lib/onboarding";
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
  return <StepFrame step={etape}>{etape === "studio" ? <IdentityStep {...step} /> : <ContinueFooter {...step} />}</StepFrame>;
}

type StepProps = { slug: string; studio: Awaited<ReturnType<typeof getDraft>>; step: Step; back?: string; missing: boolean };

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
