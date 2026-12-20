"use server";
import { revalidatePath } from "next/cache";
import { z } from "zod";
import { getStudioContext } from "@/lib/dashboard";
import { expireStudioHosts, revalidateStudioHosts } from "@/lib/studio-cache";
import { RoomInput } from "@/lib/studio-settings";
import { createSessionClient } from "@/lib/supabase/server";

type Refusal = "invalid" | "failed" | "ownerOnly" | "room_has_bookings" | "last_room";
export type RoomState = { status: "idle" | "saved" | "error"; message?: Refusal; at?: number };
const refuse = (message: Refusal): RoomState => ({ status: "error", message });

async function done(slug: string, studioId: string, atOnce = false): Promise<RoomState> {
  await (atOnce ? expireStudioHosts : revalidateStudioHosts)(studioId, slug);
  revalidatePath(`/d/${slug}`, "layout");
  revalidatePath(`/onboarding/${slug}`, "layout");
  return { status: "saved", at: Date.now() };
}

// Owner's session: rooms_owner_write applies, and rooms_hide_guard decides whether a room may be hidden.
export async function saveRoom(slug: string, _: RoomState, form: FormData): Promise<RoomState> {
  const ctx = await getStudioContext(slug);
  if (ctx.role !== "owner") return refuse("ownerOnly");
  const parsed = RoomInput.safeParse({ id: form.get("id") ?? undefined, name: form.get("name"), description: form.get("description") ?? "" });
  if (!parsed.success) return refuse("invalid");
  const { id, ...row } = parsed.data;
  const supabase = await createSessionClient();
  const { error } = id
    ? await supabase.from("rooms").update(row).eq("id", id).eq("studio_id", ctx.studio.id)
    : await supabase.from("rooms").insert({ ...row, studio_id: ctx.studio.id, sort: Number(form.get("sort") ?? 0) || 0 });
  if (error) { console.error("room", error); return refuse("failed"); }
  return done(slug, ctx.studio.id);
}

const Toggle = z.object({ id: z.uuid(), active: z.enum(["true", "false"]) });

export async function toggleRoom(slug: string, _: RoomState, form: FormData): Promise<RoomState> {
  const ctx = await getStudioContext(slug);
  if (ctx.role !== "owner") return refuse("ownerOnly");
  const parsed = Toggle.safeParse({ id: form.get("id"), active: form.get("active") });
  if (!parsed.success) return refuse("invalid");
  const supabase = await createSessionClient();
  const { error } = await supabase.from("rooms").update({ is_active: parsed.data.active === "true" })
    .eq("id", parsed.data.id).eq("studio_id", ctx.studio.id);
  if (error?.message === "room_has_bookings" || error?.message === "last_room") return refuse(error.message);
  if (error) { console.error("toggle room", error); return refuse("failed"); }
  return done(slug, ctx.studio.id, true); // a hidden room must not be bookable for one more visit
}
