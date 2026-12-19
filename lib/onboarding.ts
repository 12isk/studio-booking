// The setup's steps. Pure: shared by the wizard, its actions and the reminder emails.
export const STEPS = ["studio", "image", "salles", "tarifs", "horaires", "regles", "paiements", "lancer"] as const;
export type Step = (typeof STEPS)[number];

export const isStep = (s: string): s is Step => (STEPS as readonly string[]).includes(s);
export const stepIndex = (s: Step): number => STEPS.indexOf(s);
export const nextStep = (s: Step): Step | null => STEPS[stepIndex(s) + 1] ?? null;

/** The step to resume at once `done` is finished. Going back to fix something never moves it backwards. */
export function furthest(saved: Step, done: Step): Step {
  const next = nextStep(done) ?? done;
  return stepIndex(next) > stepIndex(saved) ? next : saved;
}

/** What a studio has so far: active rooms and services, opening windows, a way to be paid. */
export type Setup = { rooms: number; offerings: number; hours: number; payments: boolean };
export type Needed = "salles" | "tarifs" | "horaires" | "paiements";

/** The steps going live still needs. Same conditions as the studios_go_live trigger. */
export function missingFor(setup: Setup): Needed[] {
  const missing: Needed[] = [];
  if (!setup.rooms) missing.push("salles");
  if (!setup.offerings) missing.push("tarifs");
  if (!setup.hours) missing.push("horaires");
  if (!setup.payments) missing.push("paiements");
  return missing;
}
