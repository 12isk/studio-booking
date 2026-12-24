"use server";
import { revalidatePath } from "next/cache";
import { notFound } from "next/navigation";
import { z } from "zod";
import { requireAdmin } from "@/lib/admin";
import { expireStudioHosts } from "@/lib/studio-cache";

const REFUSALS = ["not_live", "not_suspended", "payments_not_connected", "setup_incomplete", "unpaid"] as const;
type Refusal = (typeof REFUSALS)[number] | "invalid" | "failed";
export type StatusState = { done?: "suspended" | "reopened"; error?: Refusal; at?: number };

const Slug = z.string().max(40);
const Reason = z.string().trim().min(3).max(300);

async function change(slug: string, reason: string | null): Promise<StatusState> {
  const { supabase } = await requireAdmin();
  const { data: studio } = await supabase.from("studios").select("id").eq("slug", Slug.parse(slug)).maybeSingle();
  if (!studio) notFound();
  const { error } = reason === null
    ? await supabase.rpc("admin_reopen_studio", { p_studio: studio.id })
    : await supabase.rpc("admin_suspend_studio", { p_studio: studio.id, p_reason: reason });
  if (error) {
    const known = REFUSALS.find((r) => r === error.message);
    if (!known) console.error("admin status", error.message);
    return { error: known ?? "failed" };
  }
  await expireStudioHosts(studio.id, slug);
  revalidatePath("/admin", "layout");
  revalidatePath(`/d/${slug}`, "layout");
  return { done: reason === null ? "reopened" : "suspended", at: Date.now() };
}

export async function suspendStudio(slug: string, _: StatusState, form: FormData): Promise<StatusState> {
  await requireAdmin();
  const reason = Reason.safeParse(form.get("reason"));
  return reason.success ? change(slug, reason.data) : { error: "invalid" };
}

export async function reopenStudio(slug: string, _state: StatusState): Promise<StatusState> {
  return change(slug, null);
}
