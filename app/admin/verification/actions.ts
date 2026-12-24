"use server";
import { notFound, redirect } from "next/navigation";
import { z } from "zod";
import { adminNext, adminState } from "@/lib/admin";
import { adminDoor } from "@/lib/admin-rules";
import { createSessionClient } from "@/lib/supabase/server";

export type SetupState = { error?: "failed"; factorId?: string; qr?: string; secret?: string };
export type CodeState = { error?: "wrong" | "failed" };

// Not requireAdmin(): people come here precisely because their session isn't strong enough yet.
async function listedAdmin() {
  const supabase = await createSessionClient();
  const { data: { user } } = await supabase.auth.getUser();
  const door = adminDoor(!!user, user ? await adminState(supabase) : "none");
  if (door === "signin") redirect("/connexion?next=/admin");
  if (door === "notFound") notFound();
  return supabase;
}

/** Starts the set-up on a click, never when the page opens: a refresh would make a new key. Never log what it returns. */
export async function startSetup(): Promise<SetupState> {
  const { mfa } = (await listedAdmin()).auth;
  const { data: factors, error } = await mfa.listFactors();
  if (error || factors.all.some((f) => f.status === "verified")) return { error: "failed" };
  for (const f of factors.all) await mfa.unenroll({ factorId: f.id });
  const { data, error: refused } = await mfa.enroll({ factorType: "totp", issuer: "Studio Booking" });
  if (refused) { console.error("admin set-up", refused.code); return { error: "failed" }; }
  return { factorId: data.id, qr: data.totp.qr_code, secret: data.totp.secret };
}

const Entry = z.object({
  factorId: z.uuid(),
  code: z.string().transform((s) => s.replace(/\s/g, "")).pipe(z.string().regex(/^\d{6}$/)),
});

export async function verifyCode(_: CodeState, form: FormData): Promise<CodeState> {
  const supabase = await listedAdmin();
  const { mfa } = supabase.auth;
  const entry = Entry.safeParse({ factorId: form.get("factor"), code: form.get("code") });
  if (!entry.success) return { error: "wrong" };
  const { error } = await mfa.challengeAndVerify(entry.data);
  if (error) {
    if (error.code === "mfa_verification_failed") return { error: "wrong" };
    console.error("admin code", error.code);
    return { error: "failed" };
  }
  // Passkeys count from the first code of this phone. Without the record they stay off, and the next code tries again.
  const { error: unrecorded } = await supabase.rpc("admin_code_confirmed");
  if (unrecorded) console.error("admin code date", unrecorded.code);
  redirect(adminNext(form.get("next") ?? undefined));
}
