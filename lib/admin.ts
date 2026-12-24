import "server-only";
import { cache } from "react";
import { notFound, redirect } from "next/navigation";
import type { SupabaseClient } from "@supabase/supabase-js";
import type { Database } from "@/lib/database.types";
import { adminDoor } from "@/lib/admin-rules";
import { appUrl } from "@/lib/env";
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
  const { data, error } = await supabase.rpc("admin_studios");
  if (error) throw new Error(`admin studios: ${error.message}`);
  return data.map((s) => ({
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

export async function listCodes() {
  const { supabase } = await requireAdmin();
  const { data, error } = await supabase.rpc("admin_codes");
  if (error) throw new Error(`admin codes: ${error.message}`);
  return data.map((c) => ({
    id: c.id, code: c.code, note: c.note, claimed: c.claimed, studioSlug: c.studio_slug,
    createdAt: new Date(c.created_at), expiresAt: new Date(c.expires_at),
  }));
}
