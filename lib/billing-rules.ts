import type { Currency } from "@/lib/money";
import { addDays } from "@/lib/format";
import { localDateOf } from "@/lib/time";

// Pure rules of the studio's subscription. Everything comes from one date: the day it has paid up to.

export type Billing = { priceMinor: number | null; due: Date | null; card: boolean; autoSuspended: boolean };
export type BillingState = "free" | "ok" | "soon" | "late" | "closed" | "blocked";
/** The last reminder sent, and the due date it was about. */
export type Sent = { stage: number; for: Date | null; at: Date | null };
/** 1: 5 days before, 2: due, 3: the warning 7 days after, 4: close. */
export type Stage = 0 | 1 | 2 | 3 | 4;

const DAY = 86_400_000;
const FREE_DAYS = 30;
/** Same 14 days as billing_suspend() and billing_try_reopen(). */
export const closesOn = (due: Date) => new Date(due.getTime() + 14 * DAY);

/** The day booking can close, as we announce it: never in the past, nor before the days of warning still owed. */
export const closesFrom = (due: Date, now: Date, warningDays = 0) =>
  new Date(Math.max(closesOn(due).getTime(), now.getTime() + warningDays * DAY));

/** Stripe charges about an hour after the period ends, so a card is late only a day after the date. */
const lateFrom = (b: Billing) => (b.card ? DAY : 0);

export function billingState(b: Billing, now: Date): BillingState {
  // Blocked: nothing keeps it closed for money any more, but it can't reopen (no payment account, no room, no hours).
  if (b.autoSuspended) return b.priceMinor !== null && b.due && closesOn(b.due) <= now ? "closed" : "blocked";
  if (b.priceMinor === null || !b.due) return "free";
  const age = now.getTime() - b.due.getTime();
  return age >= lateFrom(b) ? "late" : !b.card && age >= -5 * DAY ? "soon" : "ok";
}

/** What to send or do now; 0 = nothing. Closing always comes at least 7 days after the warning, however late we are. */
export function dueStage(b: Billing, sent: Sent, now: Date): Stage {
  if (b.autoSuspended || b.priceMinor === null || !b.due) return 0;
  const age = now.getTime() - b.due.getTime();
  const done = sent.for?.getTime() === b.due.getTime() ? sent.stage : 0;
  const target = age >= 7 * DAY ? 3 : age >= lateFrom(b) ? 2 : !b.card && age >= -5 * DAY ? 1 : 0;
  if (done < target) return target;
  return done === 3 && age >= 14 * DAY && sent.at && now.getTime() - sent.at.getTime() >= 7 * DAY ? 4 : 0;
}

/** The first due date to propose: 30 free days from going live, or from today once those have passed. */
export function firstDue(wentLiveAt: Date, now: Date, timezone: string): string {
  const today = localDateOf(now, timezone);
  const due = addDays(localDateOf(wentLiveAt, timezone), FREE_DAYS);
  return due > today ? due : addDays(today, FREE_DAYS);
}

/** An amount typed in units ("29,50"), in minor units. Null = not a price between 1 € (or 100 F CFA) and 1 000 000 minor units. */
export function parsePrice(text: string, currency: Currency): number | null {
  const m = /^(\d{1,7})(?:[.,](\d{1,2}))?$/.exec(text.replace(/\s/g, ""));
  if (!m || (currency === "XOF" && m[2])) return null;
  const minor = currency === "XOF" ? Number(m[1]) : Number(m[1]) * 100 + Number((m[2] ?? "").padEnd(2, "0"));
  return minor >= 100 && minor <= 1_000_000 ? minor : null;
}

const MIN_TRIAL = 49 * 3600_000;
/** When the first charge happens (unix seconds), so days already paid aren't lost. Stripe refuses under 48 h: less than that
 *  becomes 49 h. Undefined = charged at once. */
export function trialEnd(due: Date, now: Date): number | undefined {
  if (due <= now) return undefined;
  return Math.floor(Math.max(due.getTime(), now.getTime() + MIN_TRIAL) / 1000);
}
