"use server";
import { revalidatePath } from "next/cache";
import { redirect } from "next/navigation";
import { furthest, isStep, missingFor, nextStep, stepIndex, type Step } from "@/lib/onboarding";
import { loadSetup } from "@/lib/setup";
import { StudioIdentity } from "@/lib/studio-settings";
import { createSessionClient } from "@/lib/supabase/server";
import { getDraft } from "./[slug]/draft";

export type IdentityField = "name" | "slug" | "country" | "contactEmail" | "contactPhone" | "address";
export type IdentityState = { errors?: Partial<Record<IdentityField, "invalid" | "slug_taken" | "slug_reserved">>; failed?: boolean };

function readIdentity(form: FormData, country: unknown) {
  const text = (k: string) => String(form.get(k) ?? "");
  const parsed = StudioIdentity.safeParse({
    name: text("name"), slug: text("slug"), country, contactEmail: text("contactEmail"), contactPhone: text("contactPhone"), address: text("address"),
  });
  if (parsed.success) return { ok: true as const, data: parsed.data };
  const errors: NonNullable<IdentityState["errors"]> = {};
  for (const issue of parsed.error.issues) errors[issue.path[0] as IdentityField] ??= issue.message === "slug_reserved" ? "slug_reserved" : "invalid";
  return { ok: false as const, errors };
}

export async function createStudio(_: IdentityState, form: FormData): Promise<IdentityState> {
  const input = readIdentity(form, form.get("country"));
  if (!input.ok) return { errors: input.errors };
  const d = input.data;
  const supabase = await createSessionClient();
  const { data: slug, error } = await supabase.rpc("create_studio", {
    p_name: d.name, p_slug: d.slug, p_country: d.country, p_contact_email: d.contactEmail, p_contact_phone: d.contactPhone, p_address: d.address,
  });
  if (error?.message === "slug_taken" || error?.message === "slug_reserved") return { errors: { slug: error.message } };
  // The code is used: a second click on « Continuer » finds the studio the first one made.
  if (error?.message === "no_code") redirect("/onboarding");
  if (error || !slug) { console.error("create_studio", error?.message); return { failed: true }; }
  redirect(`/onboarding/${slug}/image`);
}

export async function updateStudio(slug: string, _: IdentityState, form: FormData): Promise<IdentityState> {
  const studio = await getDraft(slug);
  const input = readIdentity(form, studio.country);
  if (!input.ok) return { errors: input.errors };
  const d = input.data;
  const supabase = await createSessionClient();
  const { error } = await supabase.from("studios")
    .update({ name: d.name, slug: d.slug, contact_email: d.contactEmail, contact_phone: d.contactPhone, address: d.address })
    .eq("id", studio.id).select("slug").single();
  if (error?.code === "23505") return { errors: { slug: "slug_taken" } };
  if (error) { console.error("update studio", error.message); return { failed: true }; }
  revalidatePath("/d", "layout");
  redirect(`/onboarding/${d.slug}/image`);
}

/** Ends a step: checks it, remembers how far the owner got, opens the next one. */
export async function completeStep(slug: string, step: Step): Promise<void> {
  const studio = await getDraft(slug);
  const at = (s: Step) => `/onboarding/${slug}/${s}`;
  if (!isStep(step) || stepIndex(step) > stepIndex(studio.step)) redirect(at(studio.step));
  // Payments may wait (Stripe's checks can take days); only going live needs them.
  const needsWork = step === "salles" || step === "tarifs" || step === "horaires";
  if (needsWork && missingFor(await loadSetup(studio.id)).includes(step)) redirect(`${at(step)}?manque=1`);

  const supabase = await createSessionClient();
  const { error } = await supabase.from("studios")
    .update({ onboarding_step: furthest(studio.step, step), onboarding_step_at: new Date().toISOString() }).eq("id", studio.id);
  if (error) throw new Error(`setup step: ${error.message}`);
  revalidatePath(`/onboarding/${slug}`, "layout");
  redirect(at(nextStep(step) ?? step));
}

export type CodeState = { error?: "invalid" | "failed" };

/** A second studio for someone who already has an account. */
export async function claimCode(_: CodeState, form: FormData): Promise<CodeState> {
  const supabase = await createSessionClient();
  const { error } = await supabase.rpc("claim_signup_code", { p_code: String(form.get("code") ?? "").slice(0, 40) });
  if (error?.message === "invalid_code") return { error: "invalid" };
  if (error) { console.error("claim_signup_code", error.message); return { error: "failed" }; }
  redirect("/onboarding");
}
