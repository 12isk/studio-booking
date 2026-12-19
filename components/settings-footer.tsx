"use client";
import { primaryBtn } from "@/components/form-bits";
import { StepFooter, nextBtn } from "@/components/wizard-shell";
import { fr } from "@/lib/i18n/fr";

/** The end of a settings form that the setup reuses: « Enregistrer » in the dashboard, « Retour / Continuer » in
 *  the setup, where `wizard` is the previous step's address. The hidden field tells the action to end the step. */
export function SettingsFooter({ wizard, pending, saved, error }: { wizard?: string; pending: boolean; saved?: number; error?: string }) {
  const alert = error && <p role="alert" className="text-[13px] text-rec-ink">{error}</p>;
  if (wizard) {
    return (
      <>
        <input type="hidden" name="wizard" value="1" />
        {alert && <div className="mt-5">{alert}</div>}
        <StepFooter back={wizard}><button disabled={pending} className={nextBtn}>{fr.onboarding.next}</button></StepFooter>
      </>
    );
  }
  return (
    <div className="mt-6 flex items-center gap-4">
      <button disabled={pending} className={`${primaryBtn} max-md:h-11`}>{fr.settings.save}</button>
      {saved && <p key={saved} role="status" className="text-[13px] text-ink-2">{fr.settings.saved}</p>}
      {alert}
    </div>
  );
}
