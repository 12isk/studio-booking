"use server";
import { revalidatePath } from "next/cache";
import { z } from "zod";
import { getStudioContext } from "@/lib/dashboard";
import { createSessionClient } from "@/lib/supabase/server";
import { AddonInput, OfferingInput, addonRow, offeringRow } from "@/lib/offerings";
import { revalidateStudioHosts } from "@/lib/studio-cache";
import type { Currency } from "@/lib/money";

export type PriceState = { status: "idle" | "saved" | "error"; message?: "invalid" | "failed" | "ownerOnly" | "lastActive"; at?: number };

const fields = (form: FormData, keys: string[]) => Object.fromEntries(keys.map((k) => [k, form.get(k) ?? undefined]));

async function ownerContext(slug: string) {
  const ctx = await getStudioContext(slug);
  return ctx.role === "owner" ? ctx : null;
}

async function done(slug: string, studioId: string): Promise<PriceState> {
  await revalidateStudioHosts(studioId, slug);
  revalidatePath(`/d/${slug}/tarifs`);
  revalidatePath(`/onboarding/${slug}`, "layout");
  return { status: "saved", at: Date.now() };
}

// Writes go through the owner's session: RLS (offerings_owner_write / addons_owner_write) applies.
export async function saveOffering(slug: string, _: PriceState, form: FormData): Promise<PriceState> {
  const ctx = await ownerContext(slug);
  if (!ctx) return { status: "error", message: "ownerOnly" };
  const parsed = OfferingInput.safeParse(fields(form, ["id", "name", "kind", "price", "hours", "minHours", "maxHours", "roomId", "description"]));
  if (!parsed.success) return { status: "error", message: "invalid" };
  const row = offeringRow(parsed.data, ctx.studio.currency as Currency);
  const supabase = await createSessionClient();
  const { error } = parsed.data.id
    ? await supabase.from("offerings").update(row).eq("id", parsed.data.id).eq("studio_id", ctx.studio.id)
    : await supabase.from("offerings").insert({ ...row, studio_id: ctx.studio.id, sort: Number(form.get("sort") ?? 0) || 0 });
  if (error) { console.error("offering", error); return { status: "error", message: "failed" }; }
  return done(slug, ctx.studio.id);
}

const Toggle = z.object({ id: z.uuid(), active: z.enum(["true", "false"]) });

export async function toggleOffering(slug: string, form: FormData) {
  const ctx = await ownerContext(slug);
  const parsed = Toggle.safeParse(fields(form, ["id", "active"]));
  if (!ctx || !parsed.success) return;
  const supabase = await createSessionClient();
  const active = parsed.data.active === "true";
  if (!active && ctx.studio.status === "live") {
    const { count } = await supabase.from("offerings").select("id", { count: "exact", head: true }).eq("studio_id", ctx.studio.id).eq("is_active", true);
    if ((count ?? 0) <= 1) return; // a live studio keeps one bookable service; the page explains why the button is gone
  }
  const { error } = await supabase.from("offerings").update({ is_active: active }).eq("id", parsed.data.id).eq("studio_id", ctx.studio.id);
  if (error) { console.error("toggle offering", error); return; }
  await done(slug, ctx.studio.id);
}

export async function saveAddon(slug: string, _: PriceState, form: FormData): Promise<PriceState> {
  const ctx = await ownerContext(slug);
  if (!ctx) return { status: "error", message: "ownerOnly" };
  const parsed = AddonInput.safeParse(fields(form, ["id", "name", "price", "perHour"]));
  if (!parsed.success) return { status: "error", message: "invalid" };
  const row = addonRow(parsed.data, ctx.studio.currency as Currency);
  const supabase = await createSessionClient();
  const { error } = parsed.data.id
    ? await supabase.from("addons").update(row).eq("id", parsed.data.id).eq("studio_id", ctx.studio.id)
    : await supabase.from("addons").insert({ ...row, studio_id: ctx.studio.id });
  if (error) { console.error("addon", error); return { status: "error", message: "failed" }; }
  return done(slug, ctx.studio.id);
}

export async function toggleAddon(slug: string, form: FormData) {
  const ctx = await ownerContext(slug);
  const parsed = Toggle.safeParse(fields(form, ["id", "active"]));
  if (!ctx || !parsed.success) return;
  const supabase = await createSessionClient();
  const { error } = await supabase.from("addons").update({ is_active: parsed.data.active === "true" }).eq("id", parsed.data.id).eq("studio_id", ctx.studio.id);
  if (error) { console.error("toggle addon", error); return; }
  await done(slug, ctx.studio.id);
}
