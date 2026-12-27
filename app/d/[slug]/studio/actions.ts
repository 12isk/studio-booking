"use server";
import { revalidatePath } from "next/cache";
import { getStudioContext } from "@/lib/dashboard";
import { createSessionClient } from "@/lib/supabase/server";
import { revalidateStudioHosts } from "@/lib/studio-cache";
import { StudioPageInput } from "@/lib/studio-page";

export type StudioPageState = { status: "idle" | "saved" | "error"; message?: "invalid" | "failed" | "ownerOnly"; at?: number };

// Owner's session: studios_owner_update / rooms_owner_write RLS and the studios guard trigger apply.
// Files were uploaded from the browser (branding_owner_write checks the studio folder).
export async function saveStudioPage(slug: string, _: StudioPageState, form: FormData): Promise<StudioPageState> {
  const ctx = await getStudioContext(slug);
  if (ctx.role !== "owner") return { status: "error", message: "ownerOnly" };
  const roomIds = form.getAll("roomId"), roomPhotos = form.getAll("roomPhoto");
  const parsed = StudioPageInput(ctx.studio.id).safeParse({
    tagline: form.get("tagline") ?? "",
    contactEmail: form.get("contactEmail") ?? undefined,
    locale: form.get("locale") ?? undefined,
    coverPath: form.get("coverPath") ?? "",
    gallery: form.getAll("gallery"),
    rooms: roomIds.map((id, i) => ({ id, photoPath: roomPhotos[i] ?? "" })),
  });
  if (!parsed.success) return { status: "error", message: "invalid" };

  const supabase = await createSessionClient();
  const [{ data: before }, { data: rooms }] = await Promise.all([
    supabase.from("studios").select("cover_path, gallery_paths").eq("id", ctx.studio.id).single(),
    supabase.from("rooms").select("id, photo_path").eq("studio_id", ctx.studio.id),
  ]);
  const known = new Map((rooms ?? []).map((r) => [r.id, r.photo_path]));
  if (parsed.data.rooms.some((r) => !known.has(r.id))) return { status: "error", message: "invalid" };

  const { error } = await supabase.from("studios")
    .update({ locale: parsed.data.locale, tagline: parsed.data.tagline, contact_email: parsed.data.contactEmail, cover_path: parsed.data.coverPath, gallery_paths: parsed.data.gallery })
    .eq("id", ctx.studio.id);
  if (error) { console.error("studio page", error); return { status: "error", message: "failed" }; }

  const changed = parsed.data.rooms.filter((r) => known.get(r.id) !== r.photoPath);
  for (const r of changed) {
    const { error: roomError } = await supabase.from("rooms").update({ photo_path: r.photoPath }).eq("id", r.id).eq("studio_id", ctx.studio.id);
    if (roomError) { console.error("room photo", roomError); return { status: "error", message: "failed" }; }
  }

  // Files no longer referenced: drop them so the public bucket doesn't fill up.
  const keep = new Set([parsed.data.coverPath, ...parsed.data.gallery, ...parsed.data.rooms.map((r) => r.photoPath)]);
  const stale = [before?.cover_path, ...(before?.gallery_paths ?? []), ...changed.map((r) => known.get(r.id))]
    .filter((p): p is string => !!p && !keep.has(p));
  if (stale.length) await supabase.storage.from("branding").remove(stale);

  await revalidateStudioHosts(ctx.studio.id, slug);
  revalidatePath(`/d/${slug}/studio`);
  return { status: "saved", at: Date.now() };
}
