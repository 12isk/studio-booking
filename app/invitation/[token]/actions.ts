"use server";
import { redirect } from "next/navigation";
import { acceptAs, acceptWithPassword, type InviteError } from "@/lib/invitations";
import { checkNewPassword, type PasswordError } from "@/lib/password";
import { createSessionClient } from "@/lib/supabase/server";

export type AcceptState = { error?: InviteError | PasswordError | "account_exists" };

export async function createAccount(token: string, _: AcceptState, form: FormData): Promise<AcceptState> {
  const checked = checkNewPassword(form.get("password"), form.get("confirm"));
  if (!checked.ok) return { error: checked.error };
  const accepted = await acceptWithPassword(token, checked.password);
  if (!accepted.ok) return { error: accepted.error };
  const supabase = await createSessionClient();
  const { error } = await supabase.auth.signInWithPassword({ email: accepted.email, password: checked.password });
  // The account exists and the invitation is accepted: signing in by hand is all that's left.
  redirect(error ? `/connexion?next=${encodeURIComponent(accepted.next)}` : accepted.next);
}

export async function acceptSignedIn(token: string): Promise<AcceptState> {
  const supabase = await createSessionClient();
  const { data: { user } } = await supabase.auth.getUser();
  if (!user) redirect(`/connexion?next=${encodeURIComponent(`/invitation/${token}`)}`);
  const accepted = await acceptAs(token, user.id);
  if (!accepted.ok) return { error: accepted.error };
  redirect(accepted.next);
}

/** Signs this browser out and comes back to the invitation. */
export async function switchAccount(token: string) {
  const supabase = await createSessionClient();
  await supabase.auth.signOut({ scope: "local" });
  redirect(`/invitation/${encodeURIComponent(token)}`);
}
