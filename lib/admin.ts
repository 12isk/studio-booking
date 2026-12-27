import "server-only";
import { cache } from "react";
import { notFound, redirect } from "next/navigation";
import type { SupabaseClient } from "@supabase/supabase-js";
import type { Database } from "@/lib/database.types";
import { adminDoor } from "@/lib/admin-rules";
import { BILLING_COLUMNS, toBilling } from "@/lib/billing";
import { appUrl } from "@/lib/env";
import type { Currency } from "@/lib/money";
import { safeRedirectPath } from "@/lib/redirect";
import { createSessionClient } from "@/lib/supabase/server";

/** admin_state(), where an error counts as "not an admin": it never opens a door or breaks another page. */
export async function adminState(supabase: SupabaseClient<Database>): Promise<string> {
  const { data, error } = await supabase.rpc("admin_state");
  if (error) console.error("admin state", error.code);
  return error ? "none" : data;
}

/** Every admin page and action calls this first; a layout is not a guard. The database checks again. */
export const requireAdmin = cache(async () => {
  const supabase = await createSessionClient();
  const { data: { user } } = await supabase.auth.getUser();
  const door = adminDoor(!!user, user ? await adminState(supabase) : "none");
  if (!user || door === "signin") redirect("/connexion?next=/admin");
  if (door === "notFound") notFound();
  if (door === "verify") redirect("/admin/verification");
  return { supabase, userId: user.id };
});

/** Where to go after the code: a page of the admin or a studio's dashboard, the new password, else the admin's first page. */
export function adminNext(next: unknown): string {
  const path = typeof next === "string" ? safeRedirectPath(next, appUrl()) : "/admin";
  return /^\/(admin|d)\//.test(path) || path === "/connexion/nouveau-mot-de-passe" ? path : "/admin";
}

const date = (s: string | null) => (s ? new Date(s) : null);

export async function listAdminStudios() {
  const { supabase } = await requireAdmin();
  const [{ data, error }, money, subs] = await Promise.all([
    supabase.rpc("admin_studios"),
    supabase.from("studios").select("id, currency, timezone"),
    supabase.from("subscriptions").select(`studio_id, ${BILLING_COLUMNS}`),
  ]);
  const failed = error ?? money.error ?? subs.error;
  if (failed || !data) throw new Error(`admin studios: ${failed?.message}`);
  const moneyOf = new Map(money.data?.map((m) => [m.id, m]));
  const billingOf = new Map(subs.data?.map((b) => [b.studio_id, b]));
  return data.map((s) => ({
    currency: (moneyOf.get(s.id)?.currency ?? "EUR") as Currency, timezone: moneyOf.get(s.id)?.timezone ?? "Europe/Paris",
    billing: toBilling(billingOf.get(s.id) ?? null),
    id: s.id, slug: s.slug, name: s.name, status: s.status, doneForYou: s.done_for_you, contactEmail: s.contact_email, ownerEmails: s.owner_emails,
    step: s.onboarding_step, stepAt: date(s.onboarding_step_at), createdAt: new Date(s.created_at), wentLiveAt: date(s.went_live_at),
    lastBookingAt: date(s.last_booking_at), upcoming: s.upcoming, overdueRefunds: s.overdue_refunds,
  }));
}
export type AdminStudio = Awaited<ReturnType<typeof listAdminStudios>>[number];

export async function adminLog(studioId: string) {
  const { supabase } = await requireAdmin();
  const { data, error } = await supabase.rpc("admin_log_entries", { p_studio: studioId });
  if (error) throw new Error(`admin log: ${error.message}`);
  return data;
}

/** The studio's own addresses, working or not. */
export async function studioDomains(studioId: string) {
  const { supabase } = await requireAdmin();
  const { data, error } = await supabase.from("studio_domains").select("hostname, verified_at").eq("studio_id", studioId).order("created_at");
  if (error) throw new Error(`admin domains: ${error.message}`);
  return data.map((d) => ({ hostname: d.hostname, works: d.verified_at !== null }));
}

export async function listCodes() {
  const { supabase } = await requireAdmin();
  const { data, error } = await supabase.rpc("admin_codes");
  if (error) throw new Error(`admin codes: ${error.message}`);
  return data.map((c) => ({
    id: c.id, code: c.code, note: c.note, claimed: c.claimed, studioSlug: c.studio_slug,
    createdAt: new Date(c.created_at), expiresAt: new Date(c.expires_at),
  }));
}
