"use server";
import { revalidatePath } from "next/cache";
import { notFound } from "next/navigation";
import { z } from "zod";
import { requireAdmin } from "@/lib/admin";
import { domainWorks, parseDomain } from "@/lib/domains";
import { env } from "@/lib/env";
import { expireStudioHosts } from "@/lib/studio-cache";
import { createAdminClient } from "@/lib/supabase/admin";

export type DomainState = { done?: "added" | "works" | "removed"; error?: "invalid" | "domain_taken" | "not_ready" | "failed"; typed?: string; hostname?: string; at?: number };

const Slug = z.string().max(40);

async function studioOf(slug: string) {
  const { supabase } = await requireAdmin();
  const { data: studio } = await supabase.from("studios").select("id").eq("slug", Slug.parse(slug)).maybeSingle();
  if (!studio) notFound();
  return { supabase, id: studio.id };
}

export async function addDomain(slug: string, _: DomainState, form: FormData): Promise<DomainState> {
  const { supabase, id } = await studioOf(slug);
  const typed = String(form.get("hostname") ?? "").slice(0, 300);
  const hostname = parseDomain(typed, env.rootDomain);
  if (!hostname) return { error: "invalid", typed, at: Date.now() };
  const { error } = await supabase.rpc("admin_add_domain", { p_studio: id, p_hostname: hostname });
  if (error) {
    if (error.message === "domain_taken") return { error: "domain_taken", typed, at: Date.now() };
    console.error("add domain", error.message);
    return { error: "failed", typed, at: Date.now() };
  }
  revalidatePath("/admin", "layout");
  return { done: "added", hostname, at: Date.now() };
}

export async function checkDomain(slug: string, hostname: string, _state: DomainState): Promise<DomainState> {
  const { supabase, id } = await studioOf(slug);
  // Only an address already saved for this studio is ever called.
  const { data: row } = await supabase.from("studio_domains").select("hostname").eq("studio_id", id).eq("hostname", z.string().max(253).parse(hostname)).maybeSingle();
  if (!row) return { error: "failed", at: Date.now() };
  if (!(await domainWorks(row.hostname))) return { error: "not_ready", at: Date.now() };
  const { error } = await createAdminClient().from("studio_domains").update({ verified_at: new Date().toISOString() }).eq("hostname", row.hostname).eq("studio_id", id);
  if (error) { console.error("verify domain", error); return { error: "failed", at: Date.now() }; }
  await expireStudioHosts(id, slug);
  revalidatePath("/admin", "layout");
  return { done: "works", at: Date.now() };
}

export async function removeDomain(slug: string, hostname: string, _state: DomainState): Promise<DomainState> {
  const { supabase, id } = await studioOf(slug);
  await expireStudioHosts(id, slug); // while the address is still in the list
  const { error } = await supabase.rpc("admin_remove_domain", { p_studio: id, p_hostname: z.string().max(253).parse(hostname) });
  if (error) { console.error("remove domain", error.message); return { error: "failed", at: Date.now() }; }
  revalidatePath("/admin", "layout");
  return { done: "removed", at: Date.now() };
}
