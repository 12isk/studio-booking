"use server";
import { redirect } from "next/navigation";
import { z } from "zod";
import { createSessionClient } from "@/lib/supabase/server";
import { appUrl } from "@/lib/env";

const Credentials = z.object({ email: z.email(), password: z.string().min(8) });

export type AuthState = { error?: "invalid" | "failed"; sent?: boolean };

export async function signInWithPassword(_: AuthState, form: FormData): Promise<AuthState> {
  const parsed = Credentials.safeParse({ email: form.get("email"), password: form.get("password") });
  if (!parsed.success) return { error: "invalid" };
  const supabase = await createSessionClient();
  const { error } = await supabase.auth.signInWithPassword(parsed.data);
  if (error) return { error: "invalid" };
  redirect("/d");
}

export async function sendMagicLink(_: AuthState, form: FormData): Promise<AuthState> {
  const email = z.email().safeParse(form.get("email"));
  if (!email.success) return { error: "invalid" };
  const supabase = await createSessionClient();
  const { error } = await supabase.auth.signInWithOtp({
    email: email.data,
    options: { emailRedirectTo: `${appUrl()}/auth/callback?next=/d`, shouldCreateUser: false },
  });
  // Same answer whether or not the account exists, so the form can't be used to probe emails.
  if (error && error.status !== 400 && error.status !== 422) return { error: "failed" };
  return { sent: true };
}

export async function signOut() {
  const supabase = await createSessionClient();
  await supabase.auth.signOut();
  redirect("/connexion");
}
