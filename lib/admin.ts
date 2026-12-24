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

/** Where to go after the code: a page of the admin or a studio's dashboard, else the admin's first page. */
export function adminNext(next: unknown): string {
  const path = typeof next === "string" ? safeRedirectPath(next, appUrl()) : "/admin";
  return /^\/(admin|d)\//.test(path) ? path : "/admin";
}
