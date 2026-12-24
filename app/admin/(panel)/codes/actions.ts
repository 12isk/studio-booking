"use server";
import { revalidatePath } from "next/cache";
import { z } from "zod";
import { requireAdmin } from "@/lib/admin";

export type CreateState = { code?: string; error?: "invalid" | "failed"; at?: number };
export type CancelState = { error?: "code_used" | "failed" };

export async function createCode(_: CreateState, form: FormData): Promise<CreateState> {
  const { supabase } = await requireAdmin();
  const note = z.string().trim().max(120).safeParse(form.get("note") ?? "");
  if (!note.success) return { error: "invalid" };
  const { data, error } = await supabase.rpc("admin_create_code", { p_note: note.data });
  if (error) { console.error("admin code", error.message); return { error: "failed" }; }
  revalidatePath("/admin/codes");
  return { code: data, at: Date.now() };
}

export async function cancelCode(_: CancelState, form: FormData): Promise<CancelState> {
  const { supabase } = await requireAdmin();
  const id = z.uuid().safeParse(form.get("id"));
  if (!id.success) return { error: "failed" };
  const { error } = await supabase.rpc("admin_cancel_code", { p_code: id.data });
  if (error) return { error: error.message === "code_used" ? "code_used" : "failed" };
  revalidatePath("/admin/codes");
  return {};
}
