import "server-only";
import type { AdminClient } from "@/lib/booking-email";
import { deliver } from "@/lib/email/deliver";
import { renderLinkEmail } from "@/lib/email/templates";
import { appUrl } from "@/lib/env";
import { fill } from "@/lib/i18n/fill";
import { fr } from "@/lib/i18n/fr";
import { isStep } from "@/lib/onboarding";
import { createAdminClient } from "@/lib/supabase/admin";

const HOUR = 3600_000;
const FIRST = 24 * HOUR;
const SECOND = 72 * HOUR;
const LATEST = 14 * 24 * HOUR;
const BATCH = 50;

/** Pure: two reminders at most, 24 h and 72 h after the last finished step, and none after 14 days. */
export function setupReminderDue(s: { stepAt: Date | null; sent: number }, now: Date): boolean {
  if (!s.stepAt) return false;
  const age = now.getTime() - s.stepAt.getTime();
  if (age > LATEST) return false;
  return (s.sent === 0 && age >= FIRST) || (s.sent === 1 && age >= SECOND);
}

/** Emails the owners of studios left half set up. Returns how many studios were reminded. */
export async function runSetupReminders(now: Date, admin: AdminClient = createAdminClient()): Promise<number> {
  const { data, error } = await admin.from("studios")
    .select("id, slug, name, onboarding_step, onboarding_step_at, onboarding_reminders")
    .eq("status", "draft").eq("done_for_you", false).lt("onboarding_reminders", 2)
    .lte("onboarding_step_at", new Date(now.getTime() - FIRST).toISOString())
    .gte("onboarding_step_at", new Date(now.getTime() - LATEST).toISOString())
    .order("onboarding_step_at").limit(BATCH);
  if (error) throw error;

  let reminded = 0;
  for (const s of data ?? []) {
    const stepAt = s.onboarding_step_at ? new Date(s.onboarding_step_at) : null;
    const before = s.onboarding_reminders;
    if (!stepAt || !setupReminderDue({ stepAt, sent: before }, now)) continue;
    // First seen late (the cron was down): one email, the last one, not two in a row.
    const last = now.getTime() - stepAt.getTime() >= SECOND;
    const count = last ? 2 : 1;

    // Claim first, on the old count: two ticks at once can't both send.
    const { data: claimed, error: claimError } = await admin.from("studios").update({ onboarding_reminders: count })
      .eq("id", s.id).eq("status", "draft").eq("onboarding_reminders", before).select("id");
    if (claimError) console.error(`setup reminder claim ${s.id}`, claimError);
    if (!claimed?.length) continue;

    if (await mailOwners(admin, s, count, last)) { reminded++; continue; }
    const { error: backError } = await admin.from("studios").update({ onboarding_reminders: before })
      .eq("id", s.id).eq("onboarding_reminders", count);
    if (backError) console.error(`setup reminder give-back ${s.id}`, backError);
  }
  return reminded;
}

/** True when at least one owner was reached. */
async function mailOwners(
  admin: AdminClient, s: { id: string; slug: string; name: string; onboarding_step: string }, count: number, last: boolean,
): Promise<boolean> {
  const { data: owners, error } = await admin.from("studio_members").select("user_id").eq("studio_id", s.id).eq("role", "owner");
  if (error) { console.error(`setup reminder owners ${s.id}`, error); return false; }
  const step = isStep(s.onboarding_step) ? s.onboarding_step : "studio";
  const help = last ? process.env.PLATFORM_EMAIL_ALERT || null : null;
  const t = fr.linkEmail;
  const content = renderLinkEmail({
    heading: t.setupTitle, subject: t.setupSubject, intro: fill(t.setupIntro, { studio: s.name, step: fr.onboarding.steps[step].title }),
    cta: t.setupCta, url: `${appUrl()}/onboarding/${s.slug}/${step}`, outro: help ? t.setupHelp : t.setupOutro,
  });
  let reached = false;
  for (const { user_id } of owners ?? []) {
    const { data } = await admin.auth.admin.getUserById(user_id);
    const to = data.user?.email;
    if (!to) continue;
    const result = await deliver({ fromName: fr.app.name, to, replyTo: help, idempotencyKey: `setup:${s.id}:${count}:${user_id}`, content });
    if (result === "sent") reached = true;
  }
  return reached;
}
