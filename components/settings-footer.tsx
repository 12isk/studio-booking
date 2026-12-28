"use client";
import { primaryBtn } from "@/components/form-bits";
import { StepFooter, nextBtn } from "@/components/wizard-shell";
import { SubmitButton } from "@/components/pending";
import { fr } from "@/lib/i18n/fr";

/** The end of a settings form that the setup reuses: « Enregistrer » in the dashboard, « Retour / Continuer » in
 *  the setup, where `wizard` is the previous step's address. The hidden field tells the action to end the step. */
export function SettingsFooter({ wizard, uploading, saved, error }: { wizard?: string; uploading?: boolean; saved?: number; error?: string }) {
  const alert = error && <p role="alert" className="text-[13px] text-rec-ink">{error}</p>;
  if (wizard) {
    return (
      <>
        <input type="hidden" name="wizard" value="1" />
        {alert && <div className="mt-5">{alert}</div>}
        <StepFooter back={wizard}><SubmitButton disabled={uploading} className={nextBtn}>{fr.onboarding.next}</SubmitButton></StepFooter>
      </>
    );
  }
  return (
    <div className="mt-6 flex items-center gap-4">
      <SubmitButton disabled={uploading} className={`${primaryBtn} max-md:h-11`}>{fr.settings.save}</SubmitButton>
      {saved && <p key={saved} role="status" className="text-[13px] text-ink-2">{fr.settings.saved}</p>}
      {alert}
    </div>
  );
}
