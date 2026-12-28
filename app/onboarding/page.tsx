import { Suspense } from "react";
import { redirect } from "next/navigation";
import { StepFrame, WizardShell } from "@/components/wizard-shell";
import { StepSkeleton } from "@/components/skeleton";
import { createAdminClient } from "@/lib/supabase/admin";
import { createSessionClient } from "@/lib/supabase/server";
import { listMyStudios } from "@/lib/my-studios";
import { env } from "@/lib/env";
import { fr } from "@/lib/i18n/fr";
import { CodeForm } from "./code-form";
import { StudioForm } from "./studio-form";

export default function OnboardingPage() {
  return (
    <WizardShell>
      <Suspense fallback={<StepSkeleton />}><Start /></Suspense>
    </WizardShell>
  );
}

// Holding a code: create a studio. No code left: back to the unfinished studio, or enter another code.
async function Start() {
  const supabase = await createSessionClient();
  const { data: { user } } = await supabase.auth.getUser();
  if (!user) redirect("/connexion?next=/onboarding");

  // Owners can't read codes, so the server looks for theirs.
  const { data: codes, error } = await createAdminClient().from("signup_codes")
    .select("id").eq("claimed_by", user.id).is("studio_id", null).limit(1);
  if (error) throw new Error(`signup codes: ${error.message}`);
  if (codes.length) {
    return <StepFrame step="studio"><StudioForm initial={{ contactEmail: user.email ?? "" }} rootDomain={env.rootDomain} /></StepFrame>;
  }

  const unfinished = (await listMyStudios(supabase, user.id)).find((s) => s.status === "draft" && s.role === "owner");
  if (unfinished) redirect(`/onboarding/${unfinished.slug}/${unfinished.onboarding_step}`);
  return (
    <>
      <h1 className="text-[26px] font-medium leading-tight tracking-[-0.02em] md:text-[32px]">{fr.onboarding.codeTitle}</h1>
      <p className="mt-1.5 text-[15px] text-ink-2">{fr.onboarding.codeHint}</p>
      <div className="mt-6 rounded-2xl border border-line bg-surface p-5 md:p-8"><CodeForm /></div>
    </>
  );
}
