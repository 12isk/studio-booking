import { billingState, type Billing } from "@/lib/billing-rules";

// Pure rules of the platform admin. The database decides who is an admin (is_platform_admin); these only say what to show.

export type AdminDoor = "signin" | "notFound" | "verify" | "open";

/** Where someone who asks for an admin page goes. `state` is the answer of admin_state(); anything unknown is a no. */
export function adminDoor(signedIn: boolean, state: string): AdminDoor {
  if (!signedIn) return "signin";
  return state === "ok" ? "open" : state === "needs_code" ? "verify" : "notFound";
}

/** The code page: `asked` is true when a page sent the admin there. A passkey opens the admin without a code, but
 *  Supabase still wants the code (aal2) to add or remove a passkey. */
export const showsCodeForm = (state: string, aal: string | null, asked: boolean) =>
  state === "needs_code" || (state === "ok" && asked && aal !== "aal2");

const DAY = 86_400_000;
export type StudioFlag = "stuck" | "refunds" | "unpaid" | "blocked";

/** What needs a look: a setup that stopped for 3 days (unless we do it for them), refunds nobody made in 72 h, an unpaid subscription. */
export function studioFlags(s: { status: string; doneForYou: boolean; stepAt: Date | null; overdueRefunds: number; billing: Billing }, now: Date): StudioFlag[] {
  const flags: StudioFlag[] = [];
  if (s.status === "draft" && !s.doneForYou && s.stepAt && stuckDays(s.stepAt, now) >= 3) flags.push("stuck");
  if (s.overdueRefunds > 0) flags.push("refunds");
  const billing = billingState(s.billing, now);
  if (billing === "late" || billing === "closed") flags.push("unpaid");
  if (billing === "blocked") flags.push("blocked");
  return flags;
}
export const stuckDays = (stepAt: Date, now: Date) => Math.floor((now.getTime() - stepAt.getTime()) / DAY);

type Row = { name: string; flags: StudioFlag[] };
export const byAttention = (a: Row, b: Row) =>
  Number(b.flags.length > 0) - Number(a.flags.length > 0) || a.name.localeCompare(b.name, "fr");

export type CodeStatus = "used" | "claimed" | "expired" | "free";
export function codeStatus(c: { claimed: boolean; studioSlug: string | null; expiresAt: Date }, now: Date): CodeStatus {
  return c.studioSlug ? "used" : c.claimed ? "claimed" : c.expiresAt <= now ? "expired" : "free";
}

/** The passkey button shows only on the way to the admin, so studio owners never see it. */
export const showsPasskey = (next: string | undefined) => !!next && /^\/admin(?:[/?]|$)/.test(next);

/** Same rule as is_platform_admin(): one passkey added before the authenticator app was confirmed (perhaps with the
 *  password alone), and none opens the admin without the code. `confirmedAt`: admin_code_date(). */
export const passkeyTooOld = (passkeys: string[], confirmedAt: string | null) =>
  passkeys.some((p) => !confirmedAt || Date.parse(p) <= Date.parse(confirmedAt));

/** The person closed the browser's passkey prompt (Supabase wraps the browser's error in `cause`). */
export function passkeyCancelled(error: object): boolean {
  const { code, cause } = error as { code?: string; cause?: { name?: string } };
  return code === "ERROR_CEREMONY_ABORTED" || cause?.name === "NotAllowedError";
}
