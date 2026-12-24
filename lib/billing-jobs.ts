import "server-only";
import { BILLING_COLUMNS, toBilling } from "@/lib/billing";
import { billingMail } from "@/lib/billing-mail";
import { dueStage, type Stage } from "@/lib/billing-rules";
import type { AdminClient } from "@/lib/booking-email";
import { deliver } from "@/lib/email/deliver";
import { appUrl } from "@/lib/env";
import { fr } from "@/lib/i18n/fr";
import { ownerEmails } from "@/lib/owners";
import { revalidateStudioHosts } from "@/lib/studio-cache";
import { createAdminClient } from "@/lib/supabase/admin";

const COLUMNS = `studio_id, ${BILLING_COLUMNS}, reminder_stage, reminder_for, reminder_at` as const;
const SOON = 5 * 86_400_000;
type Studio = { id: string; slug: string; name: string; currency: string; timezone: string };
type RefreshCard = (admin: AdminClient, studioId: string) => Promise<void>;
type Outcome = "reminded" | "closed" | null;

const read = async (admin: AdminClient, id: string) => {
  const { data, error } = await admin.from("subscriptions").select(COLUMNS).eq("studio_id", id).maybeSingle();
  if (error) throw error;
  return data;
};
type Row = NonNullable<Awaited<ReturnType<typeof read>>>;
const date = (s: string | null) => (s ? new Date(s) : null);
const stageOf = (row: Row, now: Date) =>
  dueStage(toBilling(row), { stage: row.reminder_stage, for: date(row.reminder_for), at: date(row.reminder_at) }, now);

/** Reminds owners about their subscription, closes online booking after 14 unpaid days, and reopens what can be.
 *  `refreshCard` asks Stripe before anything happens to a studio that pays by card; without it they are left alone. */
export async function runBilling(
  now: Date, admin: AdminClient = createAdminClient(), refreshCard?: RefreshCard,
): Promise<{ reminded: number; closed: number }> {
  const count = { reminded: 0, closed: 0 };
  const { data: rows, error } = await admin.from("subscriptions").select(COLUMNS)
    .not("price_minor", "is", null).is("auto_suspended_at", null)
    .lte("current_period_end", new Date(now.getTime() + SOON).toISOString()).order("current_period_end");
  if (error) throw error;
  const due = (rows ?? []).filter((r) => stageOf(r, now) > 0);
  if (due.length) {
    const { data: studios, error: studioError } = await admin.from("studios").select("id, slug, name, currency, timezone")
      .in("id", due.map((r) => r.studio_id)).eq("status", "live");
    if (studioError) throw studioError;
    const studioOf = new Map((studios ?? []).map((s) => [s.id, s]));
    for (const row of due) {
      const studio = studioOf.get(row.studio_id);
      if (!studio) continue;
      try {
        const outcome = await one(admin, studio, row, now, refreshCard);
        if (outcome) count[outcome]++;
      } catch (e) {
        console.error(`billing ${studio.id}`, e);
      }
    }
  }
  await reopen(admin, refreshCard);
  return count;
}

async function one(admin: AdminClient, studio: Studio, seen: Row, now: Date, refreshCard?: RefreshCard): Promise<Outcome> {
  let row = seen;
  if (toBilling(row).card) {
    if (!refreshCard) return null;
    await refreshCard(admin, studio.id);
    const fresh = await read(admin, studio.id);
    if (!fresh) return null;
    row = fresh;
  }
  const stage = stageOf(row, now);
  if (!stage || !row.current_period_end) return null;

  if (stage === 4) {
    // The database checks the date, the 14 days and the warning again.
    const { data: closed, error } = await admin.rpc("billing_suspend", { p_studio: studio.id, p_due: row.current_period_end });
    if (error) throw error;
    if (!closed) return null;
    await revalidateStudioHosts(studio.id, studio.slug, admin);
    await mail(admin, studio, row, stage, now);
    return "closed";
  }

  // Claim first, on the date and the reminder we read: two ticks can't both send, nor after a payment.
  const before = { reminder_stage: row.reminder_stage, reminder_for: row.reminder_for, reminder_at: row.reminder_at };
  const claim = admin.from("subscriptions")
    .update({ reminder_stage: stage, reminder_for: row.current_period_end, reminder_at: now.toISOString() })
    .eq("studio_id", studio.id).eq("current_period_end", row.current_period_end);
  const { data: claimed, error } = await (row.reminder_at ? claim.eq("reminder_at", row.reminder_at) : claim.is("reminder_at", null)).select("studio_id");
  if (error) throw error;
  if (!claimed?.length) return null;
  let sent = false;
  try {
    sent = await mail(admin, studio, row, stage, now);
  } finally {
    // Nobody was told: it doesn't count, and booking never closes without the warning.
    if (!sent) {
      const { error: backError } = await admin.from("subscriptions").update(before)
        .eq("studio_id", studio.id).eq("reminder_at", now.toISOString());
      if (backError) console.error(`billing give-back ${studio.id}`, backError);
    }
  }
  return sent ? "reminded" : null;
}

/** True when at least one owner was reached. */
async function mail(admin: AdminClient, studio: Studio, row: Row, stage: Exclude<Stage, 0>, now: Date): Promise<boolean> {
  const replyTo = process.env.PLATFORM_EMAIL_ALERT || null;
  const due = row.current_period_end!;
  const content = billingMail(stage, {
    studio, priceMinor: row.price_minor!, due: new Date(due), card: toBilling(row).card, canReply: !!replyTo, appUrl: appUrl(),
  }, now);
  let reached = false;
  for (const o of await ownerEmails(admin, studio.id)) {
    const result = await deliver({
      fromName: fr.app.name, to: o.email, replyTo, idempotencyKey: `billing:${studio.id}:${new Date(due).toISOString()}:${stage}:${o.id}`, content,
    });
    if (result === "sent") reached = true;
  }
  return reached;
}

/** A studio that paid but couldn't go live again (no payment account, no room) reopens once that is fixed. */
async function reopen(admin: AdminClient, refreshCard?: RefreshCard) {
  const { data, error } = await admin.from("subscriptions").select(`studio_id, ${BILLING_COLUMNS}`).not("auto_suspended_at", "is", null);
  if (error) throw error;
  for (const row of data ?? []) {
    const { studio_id } = row;
    // Stripe may have been paid without us hearing of it. If it can't answer, what we know still counts.
    if (refreshCard && toBilling(row).card) await refreshCard(admin, studio_id).catch((e) => console.error(`billing card ${studio_id}`, e));
    const { data: answer, error: failed } = await admin.rpc("billing_try_reopen", { p_studio: studio_id });
    if (failed) console.error(`billing reopen ${studio_id}`, failed);
    if (answer !== "reopened") continue;
    const { data: found } = await admin.from("studios").select("id, slug").eq("id", studio_id);
    for (const s of found ?? []) if (s.id === studio_id) await revalidateStudioHosts(s.id, s.slug, admin);
  }
}
