"use server";
import { revalidatePath } from "next/cache";
import { notFound } from "next/navigation";
import { z } from "zod";
import { requireAdmin } from "@/lib/admin";
import { parsePrice } from "@/lib/billing-rules";
import type { Currency } from "@/lib/money";
import { closeCheckout } from "@/lib/payments/stripe-billing";
import { createAdminClient } from "@/lib/supabase/admin";
import { expireStudioHosts } from "@/lib/studio-cache";

const REFUSALS = ["invalid", "date_past", "not_opened_yet", "pays_by_card", "no_price", "already_recorded"] as const;
type Refusal = (typeof REFUSALS)[number] | "failed";
export type BillingFormState = {
  done?: "saved" | "paid" | "reopened" | "still_closed"; error?: Refusal; at?: number; typed?: Record<string, string>;
};

const Slug = z.string().max(40);
const Payment = z.object({
  due: z.iso.datetime({ offset: true }), months: z.coerce.number().int().min(1).max(12),
  method: z.enum(["wave", "orange_money", "mtn_momo", "moov_money", "bank_transfer", "cash"]), reference: z.string().trim().max(120),
});
const typedIn = (form: FormData) => Object.fromEntries([...form].filter((e): e is [string, string] => typeof e[1] === "string" && !e[0].startsWith("$")));

async function studioOf(slug: string) {
  const { supabase } = await requireAdmin();
  const { data: studio } = await supabase.from("studios").select("id, currency").eq("slug", Slug.parse(slug)).maybeSingle();
  if (!studio) notFound();
  return { supabase, studio };
}

async function finish(
  slug: string, studioId: string, ok: "saved" | "paid", r: { data: string | null; error: { message: string } | null }, form: FormData,
): Promise<BillingFormState> {
  const known = REFUSALS.find((x) => x === r.error?.message);
  if (r.error && !known) console.error("admin billing", r.error.message);
  // Also after a refusal: "already recorded" means the page shows an old date.
  revalidatePath("/admin", "layout");
  if (r.error) return { error: known ?? "failed", typed: typedIn(form), at: Date.now() };
  revalidatePath(`/d/${slug}`, "layout");
  if (r.data === "reopened") await expireStudioHosts(studioId, slug);
  return { done: r.data === "reopened" || r.data === "still_closed" ? r.data : ok, at: Date.now() };
}

/** False: Stripe couldn't tell whether the owner is paying right now, so nothing is recorded. */
const noOpenCheckout = (studioId: string) => closeCheckout(createAdminClient(), studioId).then(() => true, (e) => { console.error("close checkout", e); return false; });

/** Blank price = free. */
export async function setPrice(slug: string, _: BillingFormState, form: FormData): Promise<BillingFormState> {
  const { supabase, studio } = await studioOf(slug);
  const text = String(form.get("price") ?? "").trim();
  const price = text ? parsePrice(text, studio.currency as Currency) : null;
  const due = text ? z.iso.date().safeParse(form.get("due")) : null;
  if (text && (price === null || !due?.success)) return { error: "invalid", typed: typedIn(form), at: Date.now() };
  if (!(await noOpenCheckout(studio.id))) return { error: "failed", typed: typedIn(form), at: Date.now() };
  const r = await supabase.rpc("admin_set_subscription", { p_studio: studio.id, p_price_minor: price, p_due: due?.data ?? null });
  return finish(slug, studio.id, "saved", r, form);
}

export async function markPaid(slug: string, _: BillingFormState, form: FormData): Promise<BillingFormState> {
  const { supabase, studio } = await studioOf(slug);
  const p = Payment.safeParse(Object.fromEntries(form));
  if (!p.success) return { error: "invalid", typed: typedIn(form), at: Date.now() };
  if (!(await noOpenCheckout(studio.id))) return { error: "failed", typed: typedIn(form), at: Date.now() };
  const r = await supabase.rpc("admin_mark_paid", {
    p_studio: studio.id, p_due: p.data.due, p_months: p.data.months, p_method: p.data.method, p_reference: p.data.reference || null,
  });
  return finish(slug, studio.id, "paid", r, form);
}
