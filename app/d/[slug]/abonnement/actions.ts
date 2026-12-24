"use server";
import { redirect } from "next/navigation";
import { readBilling } from "@/lib/billing";
import { getStudioContext, type StudioContext } from "@/lib/dashboard";
import { openCheckout, openPortal } from "@/lib/payments/stripe-billing";
import { createAdminClient } from "@/lib/supabase/admin";

export type CardState = { error?: boolean };

/** The studio's own owners only: support must not put a card, or cancel one, for someone. */
async function toStripe(slug: string, open: (ctx: StudioContext) => Promise<string>): Promise<CardState> {
  const ctx = await getStudioContext(slug);
  if (ctx.role !== "owner" || ctx.asAdmin) return { error: true };
  let url: string;
  try {
    url = await open(ctx);
  } catch (e) {
    console.error("subscription card", e);
    return { error: true };
  }
  redirect(url);
}

export async function payByCard(slug: string, _: CardState): Promise<CardState> {
  return toStripe(slug, ({ studio, email }) => openCheckout(createAdminClient(), { studioId: studio.id, slug: studio.slug, name: studio.name, email }));
}

export async function manageCard(slug: string, _: CardState): Promise<CardState> {
  return toStripe(slug, async ({ studio }) => {
    const { customer } = await readBilling(createAdminClient(), studio.id);
    if (!customer) throw new Error("no_customer");
    return openPortal(customer, studio.slug);
  });
}
