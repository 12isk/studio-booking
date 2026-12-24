// Rules for choosing a new password. Sign-in has no local rule on purpose (see app/connexion/actions.ts):
// Supabase owns the policy, so shorter passwords set earlier keep working.
export const PASSWORD_MIN = 8;
const PASSWORD_MAX_BYTES = 72; // bcrypt's limit, enforced by Supabase too

export type PasswordError = "tooShort" | "tooLong" | "mismatch" | "samePassword" | "weak" | "linkExpired" | "needsCode" | "failed";

/** Never trimmed: spaces are part of a password. */
export function checkNewPassword(password: unknown, confirm: unknown): { ok: true; password: string } | { ok: false; error: PasswordError } {
  if (typeof password !== "string" || password.length < PASSWORD_MIN) return { ok: false, error: "tooShort" };
  if (new TextEncoder().encode(password).length > PASSWORD_MAX_BYTES) return { ok: false, error: "tooLong" };
  if (password !== confirm) return { ok: false, error: "mismatch" };
  return { ok: true, password };
}

const SUPABASE_ERRORS: Record<string, PasswordError> = {
  same_password: "samePassword",
  weak_password: "weak",
  session_not_found: "linkExpired",
  session_expired: "linkExpired",
  reauthentication_needed: "linkExpired",
  insufficient_aal: "needsCode",
};
export const passwordErrorKey = (code: string | undefined): PasswordError => SUPABASE_ERRORS[code ?? ""] ?? "failed";

/** Supabase refuses a new password on an account with a phone code until this session has confirmed it (aal2). */
export const mustConfirmCode = (factors: { status: string }[] | undefined, aal: string | null) =>
  aal !== "aal2" && !!factors?.some((f) => f.status === "verified");
