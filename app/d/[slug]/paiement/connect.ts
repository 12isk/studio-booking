import "server-only";
import type { StudioContext } from "@/lib/dashboard";
import { createSessionClient } from "@/lib/supabase/server";
import { startStripeConnect } from "@/lib/payments/stripe-account";

/** A fresh onboarding link for the studio in `ctx`. Owner only: the account row is written with the service role. */
export async function openStripeConnect(ctx: StudioContext): Promise<string> {
  if (ctx.role !== "owner") throw new Error("not_allowed");
  const { data } = await (await createSessionClient()).from("studios").select("contact_email").eq("id", ctx.studio.id).single();
  return startStripeConnect({ ...ctx.studio, contactEmail: data?.contact_email ?? null }, ctx.email ?? "");
}
