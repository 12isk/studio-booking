"use server";
import { revalidatePath } from "next/cache";
import { redirect } from "next/navigation";
import { z } from "zod";
import { getStudioContext } from "@/lib/dashboard";
import { inviteMember } from "@/lib/invitations";
import { createAdminClient } from "@/lib/supabase/admin";
import { createSessionClient } from "@/lib/supabase/server";

type Refusal = "invalid" | "failed" | "ownerOnly" | "already_member" | "too_many" | "last_owner";
export type TeamState = { status: "idle" | "done" | "error"; message?: Refusal; at?: number };
const refuse = (message: Refusal): TeamState => ({ status: "error", message });
const done = (slug: string): TeamState => {
  revalidatePath(`/d/${slug}`, "layout");
  return { status: "done", at: Date.now() };
};

const Role = z.enum(["owner", "staff"]);
const Invite = z.object({ email: z.string().trim().toLowerCase().max(254).pipe(z.email()), role: Role });

export async function invite(slug: string, _: TeamState, form: FormData): Promise<TeamState> {
  const ctx = await getStudioContext(slug);
  if (ctx.role !== "owner") return refuse("ownerOnly");
  const parsed = Invite.safeParse({ email: form.get("email"), role: form.get("role") });
  if (!parsed.success) return refuse("invalid");
  const result = await inviteMember(ctx.studio, parsed.data.email, parsed.data.role, ctx.userId);
  return result === "sent" ? done(slug) : refuse(result);
}

// The invitations table has no policies: service client, limited to the owner's studio.
export async function cancelInvite(slug: string, _: TeamState, form: FormData): Promise<TeamState> {
  const ctx = await getStudioContext(slug);
  if (ctx.role !== "owner") return refuse("ownerOnly");
  const id = z.uuid().safeParse(form.get("id"));
  if (!id.success) return refuse("invalid");
  const { error } = await createAdminClient().from("invitations").delete()
    .eq("id", id.data).eq("studio_id", ctx.studio.id).eq("kind", "member").is("accepted_at", null);
  if (error) { console.error("cancel invitation", error.message); return refuse("failed"); }
  return done(slug);
}

const refusal = (message: string): TeamState => {
  if (message === "last_owner") return refuse("last_owner");
  console.error("team", message);
  return refuse("failed");
};

// Owner's session from here: members_owner_write applies, and members_last_owner_guard keeps one owner.
export async function changeRole(slug: string, _: TeamState, form: FormData): Promise<TeamState> {
  const ctx = await getStudioContext(slug);
  if (ctx.role !== "owner") return refuse("ownerOnly");
  const parsed = z.object({ user: z.uuid(), role: Role }).safeParse({ user: form.get("user"), role: form.get("role") });
  if (!parsed.success) return refuse("invalid");
  const { user, role } = parsed.data;
  const { data, error } = await (await createSessionClient()).from("studio_members").update({ role })
    .eq("studio_id", ctx.studio.id).eq("user_id", user).select("user_id");
  if (error) return refusal(error.message);
  if (!data.length) return refuse("failed");
  const state = done(slug);
  if (user === ctx.userId && role === "staff") redirect(`/d/${slug}`);
  return state;
}

export async function removeMember(slug: string, _: TeamState, form: FormData): Promise<TeamState> {
  const ctx = await getStudioContext(slug);
  if (ctx.role !== "owner") return refuse("ownerOnly");
  const user = z.uuid().safeParse(form.get("user"));
  if (!user.success) return refuse("invalid");
  const { data, error } = await (await createSessionClient()).from("studio_members").delete()
    .eq("studio_id", ctx.studio.id).eq("user_id", user.data).select("user_id");
  if (error) return refusal(error.message);
  if (!data.length) return refuse("failed");
  const state = done(slug);
  if (user.data === ctx.userId) redirect("/d");
  return state;
}
