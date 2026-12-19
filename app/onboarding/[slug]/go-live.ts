"use server";
import { revalidatePath } from "next/cache";
import { redirect } from "next/navigation";
import { getStudioContext } from "@/lib/dashboard";
import { missingFor, type Needed } from "@/lib/onboarding";
import { loadSetup } from "@/lib/setup";
import { expireStudioHosts } from "@/lib/studio-cache";
import { createSessionClient } from "@/lib/supabase/server";

export type GoLiveState = { error?: "missing" | "setup_incomplete" | "suspended" | "ownerOnly" | "failed"; missing?: Needed[] };

/** Puts the studio online. The studios_go_live trigger has the last word; this says what is missing. */
export async function goLive(slug: string): Promise<GoLiveState> {
  const { role, studio } = await getStudioContext(slug);
  if (role !== "owner") return { error: "ownerOnly" };
  if (studio.status === "suspended") return { error: "suspended" };
  const done = `/onboarding/${slug}/en-ligne`;
  if (studio.status === "live") redirect(done);

  const missing = missingFor(await loadSetup(studio.id));
  if (missing.length) return { error: "missing", missing };

  const supabase = await createSessionClient();
  const { error } = await supabase.from("studios").update({ status: "live" }).eq("id", studio.id).select("id").single();
  if (error?.message === "payments_not_connected") return { error: "missing", missing: ["paiements"] };
  if (error?.message === "setup_incomplete") return { error: "setup_incomplete" };
  if (error) { console.error("go live", error.message); return { error: "failed" }; }

  // The address may have been opened before: its 404 is cached, and must not show once more.
  await expireStudioHosts(studio.id, slug);
  revalidatePath("/d", "layout");
  redirect(done);
}
