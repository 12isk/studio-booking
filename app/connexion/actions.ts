"use server";
import { redirect } from "next/navigation";
import { z } from "zod";
import { createSessionClient } from "@/lib/supabase/server";
import { appUrl } from "@/lib/env";
import { safeRedirectPath } from "@/lib/redirect";
import { checkNewPassword, passwordErrorKey, type PasswordError } from "@/lib/password";

// No length rule here: Supabase owns the password policy (its minimum is 6). A local min(8) refused 6–7 character
// passwords before Supabase ever saw them, which looked like "password sign-in fails" (2026-12-18).
const Credentials = z.object({ email: z.email(), password: z.string().min(1).max(200) });

/** Where the person was going (an invitation, the setup), or the dashboard. Only paths of this app. */
const nextPath = (form: FormData) => safeRedirectPath(String(form.get("next") ?? "/d"), appUrl());

export type AuthState = { error?: "invalid" | "failed"; sent?: boolean };

export async function signInWithPassword(_: AuthState, form: FormData): Promise<AuthState> {
  const parsed = Credentials.safeParse({ email: form.get("email"), password: form.get("password") });
  if (!parsed.success) return { error: "invalid" };
  const supabase = await createSessionClient();
  const { error } = await supabase.auth.signInWithPassword(parsed.data);
  if (error) return { error: "invalid" };
  redirect(nextPath(form));
}

export async function sendMagicLink(_: AuthState, form: FormData): Promise<AuthState> {
  const email = z.email().safeParse(form.get("email"));
  if (!email.success) return { error: "invalid" };
  const supabase = await createSessionClient();
  const { error } = await supabase.auth.signInWithOtp({
    email: email.data,
    options: { emailRedirectTo: `${appUrl()}/auth/callback?next=${encodeURIComponent(nextPath(form))}`, shouldCreateUser: false },
  });
  // Same answer whether or not the account exists, so the form can't be used to probe emails.
  if (error && error.status !== 400 && error.status !== 422) return { error: "failed" };
  return { sent: true };
}

export async function sendPasswordReset(_: AuthState, form: FormData): Promise<AuthState> {
  const email = z.email().safeParse(form.get("email"));
  if (!email.success) return { error: "invalid" };
  const supabase = await createSessionClient();
  const { error } = await supabase.auth.resetPasswordForEmail(email.data, {
    redirectTo: `${appUrl()}/auth/callback?next=/connexion/nouveau-mot-de-passe`,
  });
  // Same answer whether or not the account exists, as for the sign-in link.
  if (error && error.status !== 400 && error.status !== 422) return { error: "failed" };
  return { sent: true };
}

export type NewPasswordState = { error?: PasswordError };

// Needs the session opened by the reset link. Supabase signs the account's other sessions out.
export async function saveNewPassword(_: NewPasswordState, form: FormData): Promise<NewPasswordState> {
  const checked = checkNewPassword(form.get("password"), form.get("confirm"));
  if (!checked.ok) return { error: checked.error };
  const supabase = await createSessionClient();
  const { data: { user } } = await supabase.auth.getUser();
  if (!user) return { error: "linkExpired" };
  const { error } = await supabase.auth.updateUser({ password: checked.password });
  if (error) { console.error("new password", error.code); return { error: passwordErrorKey(error.code) }; }
  redirect("/d");
}

export async function signOut() {
  const supabase = await createSessionClient();
  await supabase.auth.signOut();
  redirect("/connexion");
}
