import "server-only";
import { createHash, randomBytes } from "node:crypto";
import { appUrl } from "@/lib/env";
import { deliver } from "@/lib/email/deliver";
import { renderLinkEmail } from "@/lib/email/templates";
import { fill } from "@/lib/i18n/fill";
import { fr } from "@/lib/i18n/fr";
import { passwordErrorKey, type PasswordError } from "@/lib/password";
import { createAdminClient } from "@/lib/supabase/admin";
import { createSessionClient } from "@/lib/supabase/server";

type Admin = ReturnType<typeof createAdminClient>;

// The link holds the token; the database holds only its hash, so a leaked table gives no working link.
export const hashToken = (token: string): string => createHash("sha256").update(token).digest("hex");
export function newToken(): { token: string; hash: string } {
  const token = randomBytes(32).toString("base64url");
  return { token, hash: hashToken(token) };
}
export const invitationUrl = (token: string): string => `${appUrl()}/invitation/${token}`;

/** Emails a sign-up link to the holder of an invitation code. */
export async function startSignup(
  code: string, email: string, admin: Admin = createAdminClient(),
): Promise<"sent" | "invalid_code" | "too_many" | "failed"> {
  const to = email.trim().toLowerCase();
  const { token, hash } = newToken();
  const { data, error } = await admin.rpc("begin_signup", { p_code: code, p_email: to, p_token_hash: hash });
  if (error) { console.error("begin_signup", error.message); return "failed"; }
  if (data === "invalid_code" || data === "too_many") return data;
  const t = fr.linkEmail;
  const sent = await deliver({
    fromName: fr.app.name, to, idempotencyKey: hash,
    content: renderLinkEmail({
      heading: t.signupTitle, subject: t.signupSubject, intro: t.signupIntro, cta: t.signupCta, url: invitationUrl(token), outro: t.signupOutro,
    }),
  });
  return sent === "sent" ? "sent" : "failed";
}

export type Invitation = {
  kind: "signup" | "member"; email: string; studioName: string | null; state: "open" | "expired" | "accepted";
};

async function load(token: string, admin: Admin) {
  const { data, error } = await admin.from("invitations")
    .select("kind, email, expires_at, accepted_at, studios(name), signup_codes(claimed_by)")
    .eq("token_hash", hashToken(token)).maybeSingle();
  if (error) throw new Error(`invitation: ${error.message}`);
  if (!data) return null;
  const state = data.accepted_at ? "accepted" as const : new Date(data.expires_at) <= new Date() ? "expired" as const : "open" as const;
  return { ...data, kind: data.kind === "member" ? "member" as const : "signup" as const, state };
}

/** Read only: mail scanners open links too, so looking at one must change nothing. */
export async function readInvitation(token: string, admin: Admin = createAdminClient()): Promise<Invitation | null> {
  const inv = await load(token, admin);
  return inv && { kind: inv.kind, email: inv.email, studioName: inv.studios?.name ?? null, state: inv.state };
}

const INVITE_ERRORS = ["invite_invalid", "invite_expired", "invite_other_email", "code_used"] as const;
export type InviteError = (typeof INVITE_ERRORS)[number];
type Accepted<E> = { ok: true; next: string } | { ok: false; error: E };

/** Accepts for a user the caller has identified. The database checks that their email is the invited one. */
export async function acceptAs(
  token: string, userId: string, admin: Admin = createAdminClient(),
): Promise<Accepted<InviteError | "failed">> {
  const { data, error } = await admin.rpc("accept_invitation", { p_token_hash: hashToken(token), p_user: userId });
  if (error) {
    const known = INVITE_ERRORS.find((e) => e === error.message);
    if (!known) console.error("accept_invitation", error.message);
    return { ok: false, error: known ?? "failed" };
  }
  const { kind, slug } = data as { kind: string; slug: string | null };
  return { ok: true, next: kind === "member" && slug ? `/d/${slug}` : "/onboarding" };
}

/** Creates the invited person's account, then accepts. The email comes from the invitation, never from the form,
 *  and an account that already exists is left alone: its owner signs in and accepts. */
export async function acceptWithPassword(
  token: string, password: string, admin: Admin = createAdminClient(),
): Promise<{ ok: true; email: string; next: string } | { ok: false; error: InviteError | "account_exists" | PasswordError }> {
  const inv = await load(token, admin);
  if (!inv || inv.state === "accepted") return { ok: false, error: "invite_invalid" };
  if (inv.state === "expired") return { ok: false, error: "invite_expired" };
  if (inv.signup_codes?.claimed_by) return { ok: false, error: "code_used" };

  const { data, error } = await admin.auth.admin.createUser({ email: inv.email, password, email_confirm: true });
  if (error || !data.user) {
    if (error?.code === "email_exists" || error?.code === "user_already_exists") return { ok: false, error: "account_exists" };
    console.error("create account", error?.code);
    return { ok: false, error: passwordErrorKey(error?.code) };
  }
  const accepted = await acceptAs(token, data.user.id, admin);
  return accepted.ok ? { ok: true, email: inv.email, next: accepted.next } : accepted;
}

const MEMBER_DAYS = 7;
const MAX_PENDING = 10;

/** Emails an invitation to join a studio. The caller has checked that `by` owns it; studio_team checks again. */
export async function inviteMember(
  studio: { id: string; name: string }, email: string, role: "owner" | "staff", by: string,
): Promise<"sent" | "already_member" | "too_many" | "failed"> {
  const to = email.trim().toLowerCase();
  const admin = createAdminClient();
  const [team, pending] = await Promise.all([
    (await createSessionClient()).rpc("studio_team", { p_studio: studio.id }),
    admin.from("invitations").select("id, email").eq("studio_id", studio.id).eq("kind", "member").is("accepted_at", null),
  ]);
  if (team.error || pending.error) { console.error("invite", (team.error ?? pending.error)!.message); return "failed"; }
  if (team.data.some((m) => m.email.toLowerCase() === to)) return "already_member";

  // One link per person: the old one stops working as soon as its row goes.
  const old = pending.data.find((i) => i.email === to);
  if (!old && pending.data.length >= MAX_PENDING) return "too_many";
  if (old) {
    const { error } = await admin.from("invitations").delete().eq("id", old.id);
    if (error) { console.error("replace invitation", error.message); return "failed"; }
  }

  const { token, hash } = newToken();
  const { data: row, error } = await admin.from("invitations").insert({
    kind: "member", studio_id: studio.id, email: to, role, token_hash: hash, created_by: by,
    expires_at: new Date(Date.now() + MEMBER_DAYS * 86_400_000).toISOString(),
  }).select("id").single();
  if (error) { console.error("invite", error.message); return "failed"; }

  const t = fr.linkEmail;
  const sent = await deliver({
    fromName: studio.name, to, idempotencyKey: hash,
    content: renderLinkEmail({
      heading: fill(t.memberTitle, { studio: studio.name }), subject: fill(t.memberSubject, { studio: studio.name }), intro: t.memberIntro,
      cta: t.memberCta, url: invitationUrl(token), outro: t.memberOutro,
    }),
  });
  if (sent === "sent") return "sent";
  await admin.from("invitations").delete().eq("id", row.id);
  return "failed";
}
