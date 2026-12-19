"use server";
import { revalidatePath } from "next/cache";
import { redirect } from "next/navigation";
import { getStudioContext } from "@/lib/dashboard";
import { createSessionClient } from "@/lib/supabase/server";
import { manualSettingsFromForm } from "@/lib/payments/manual";
import { revalidateStudioHosts } from "@/lib/studio-cache";
import { openStripeConnect } from "./connect";

export type PaymentState = { status: "idle" | "saved" | "error"; message?: "invalid" | "failed"; at?: number };

// set_manual_payment_account() checks is_owner() itself; the role check here only spares a round trip.
export async function saveManualPayment(slug: string, _: PaymentState, form: FormData): Promise<PaymentState> {
  const ctx = await getStudioContext(slug);
  if (ctx.role !== "owner") return { status: "error", message: "failed" };
  const parsed = manualSettingsFromForm(form);
  if (!parsed.ok) return { status: "error", message: "invalid" };

  const supabase = await createSessionClient();
  const { error } = await supabase.rpc("set_manual_payment_account", {
    p_studio: ctx.studio.id, p_instructions: parsed.instructions, p_hold_minutes: parsed.holdMinutes,
  });
  if (error) { console.error("set_manual_payment_account", error); return { status: "error", message: "failed" }; }

  // /reserver reads the account (hold length, instructions) through the host cache.
  await revalidateStudioHosts(ctx.studio.id, slug);
  revalidatePath(`/d/${slug}/paiement`);
  revalidatePath(`/onboarding/${slug}`, "layout");
  return { status: "saved", at: Date.now() };
}

export type ConnectResult = { status: "idle" | "error" };

/** Sends the owner to Stripe's onboarding form. */
export async function connectStripe(slug: string): Promise<ConnectResult> {
  const ctx = await getStudioContext(slug);
  let url: string;
  try {
    url = await openStripeConnect(ctx);
  } catch (e) {
    console.error("connectStripe", e);
    return { status: "error" };
  }
  redirect(url);
}
