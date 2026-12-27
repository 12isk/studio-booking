"use server";
import { revalidatePath } from "next/cache";
import { getStudioContext } from "@/lib/dashboard";
import { LegalInput } from "@/lib/legal/input";
import { revalidateStudioHosts } from "@/lib/studio-cache";
import { createSessionClient } from "@/lib/supabase/server";

export type LegalState = { error?: "invalid" | "failed" | "ownerOnly"; saved?: number };

// Owner's session: studios_owner_update applies.
export async function saveLegal(slug: string, _: LegalState, form: FormData): Promise<LegalState> {
  const ctx = await getStudioContext(slug);
  if (ctx.role !== "owner") return { error: "ownerOnly" };
  const parsed = LegalInput.safeParse(Object.fromEntries(form));
  if (!parsed.success) return { error: "invalid" };
  const supabase = await createSessionClient();
  const { error } = await supabase.from("studios").update(parsed.data).eq("id", ctx.studio.id);
  if (error) { console.error("legal details", error); return { error: "failed" }; }
  await revalidateStudioHosts(ctx.studio.id, slug);
  revalidatePath(`/d/${slug}`, "layout"); // the notice at the top goes away
  return { saved: Date.now() };
}
