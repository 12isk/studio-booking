# Week 7b: Studio Subscriptions Implementation Plan

> **For agentic workers:** REQUIRED SUB-SKILL: Use superpowers:executing-plans to implement this plan task-by-task (native execution, then one fresh Opus review of the whole branch; fix its Important findings). Steps use checkbox (`- [ ]`) syntax for tracking.

**Goal:** Each studio pays the platform a monthly price, by mobile money (Abidjan) or card (France); one that stops paying is warned, then its online booking closes, and paying reopens it.

**Architecture:** One date decides everything: `subscriptions.current_period_end`, the day the studio has paid up to. An admin moves it by recording a payment; Stripe moves it through paid invoices. One tick job reads it to send reminders and close booking, using the suspension from week 7a. Status is always worked out from the date, never stored.

**Tech Stack:** Next.js 16, Supabase Postgres, Stripe Billing (`stripe` 23.4.0: Checkout in subscription mode, customer portal), Zod 4, Vitest. No new dependency.

**Spec:** PRD (https://claude.ai/artifact/9fwXMhCTwDARwdjZ62DggA), technical plan (https://claude.ai/artifact/9y94cBLMsBWrEx9sL7ajNs), vault `studio-booking/Platform Admin & Billing.md`, `CLAUDE.md`, and the decisions below. The two artifacts are Claude Docs: read them with the Claude Docs connector.

## Decisions

From the PRD and the user:
1. Monthly. Self-serve setup is free. France pays by card through Stripe Billing; Côte d'Ivoire pays by mobile money and the admin marks it paid.
2. 14 days of grace, then online booking closes. Existing bookings are honoured.
3. Both countries in this plan (user, 2026-12-24). Tasks 1–5 are enough to charge Abidjan; Tasks 6–7 add the card.

Set by this plan (tell the user if one proves wrong):
4. **No price means free: no reminder, never closed.** Every studio starts this way, so shipping this changes nothing until the admin sets a price. Only a studio that has been online can have one.
5. The price is per studio, in its currency (EUR or XOF). The form proposes a first due date of go-live + 30 days, or today + 30 days if that has passed.
6. Reminders to the owners: 5 days before, on the day, 7 days after. **Booking never closes unless the 7-day warning was really sent at least 7 days earlier**, even if the cron was down or the date was set late.
7. A payment counts from the old due date, so late days are not free. If the 14 days are over, it counts from today; otherwise one month could leave the studio closed.
8. Paying reopens only a studio closed for non-payment. One the admin suspended stays suspended, and gets no reminders.
9. While a card pays, the admin form is locked: the price, date and manual payments would disagree with Stripe. To change the price, the card subscription is cancelled first.
10. A card owner gets no "5 days before" email, and "payment due" only one day after the date: Stripe charges about an hour after the period ends.
11. Cancelling the card stops the next charge. The studio keeps what it paid for, then follows rule 2.
12. A month added to the 31st lands on the last day of a shorter month and stays there. At most 3 days lost, once.

**Not here:** setup fee (the two columns stay, unused), done-for-you setup, CinetPay links, yearly prices, promo codes, invoices made by us, VAT. Stripe sends its own receipts.

## Global Constraints

- **The database is live** and shared by localhost and production. Never touch `demo-abidjan` rows. Test on `test-run-w6` (XOF) and `sandbox-paris` (EUR). Ask before deleting anything and before every push (a push to `main` deploys).
- Never print secrets, codes or webhook secrets. Never make a test account a platform admin. Test emails go to `delivered+<label>@resend.dev`.
- A local tick with emails on would mail real people: locally use `?only=stripe`, which skips billing too.
- Every new function: `security definer set search_path = ''`, revoked from `public, anon`. Table changes come with their grants. Dry-run migration + SQL test in one `execute_sql` call (it ends in `raise exception`, so it rolls back), then `apply_migration`, then hand-patch `lib/database.types.ts`.
- Amounts are integer minor units. Due dates show in the studio's time zone.
- Copy in `lib/i18n/fr.ts` first, then `en.ts`. Tokens only, 44 px touch targets, works at 375 px, light and dark. Light mode of existing pages stays as it is.
- Session reads sit inside `<Suspense>`. Staff never see billing; owners do.
- Checks: `npx vitest run <file>` while working; before each commit, tests, lint, types and build side by side.

## Review Focus

1. **The admin clicks « Marquer comme payé » twice, or from an old tab:** one month is added, not two. Test: Task 1 SQL `paid_twice`.
2. **A studio pays, but can't reopen** (it removed its payment account): the payment is still recorded, the admin is told, and it reopens by itself once fixed. Tests: Task 1 SQL `paid_cannot_reopen`, Task 5.
3. **A card renewal fails:** Stripe has already moved the subscription to the next period. The studio must not look paid. Test: Task 6.
4. **The admin sets a price late, or the cron was down for weeks:** nobody is closed without a week's warning. Test: Task 2.
5. **An owner opens card checkout in two tabs:** one subscription, one charge. Tests: Tasks 6 and 7.

## File Structure

| File | Responsibility |
|---|---|
| `supabase/migrations/20261225100000_v15_subscriptions.sql`, `supabase/tests/subscriptions.sql` (new) | Columns, payments table, every write to billing |
| `lib/billing-rules.ts` (new) | Pure: state, which reminder is due, dates |
| `lib/billing.ts` (new) | Typed reads for the admin and the owner |
| `app/admin/(panel)/studios/[slug]/billing.tsx`, `billing-form.tsx`, `billing-actions.ts` (new); `(panel)/page.tsx` | Admin side |
| `app/d/[slug]/abonnement/` (new); `app/d/[slug]/layout.tsx` | Owner page, notices, menu link |
| `lib/billing-jobs.ts` (new); `lib/reminders.ts` | Reminders and closing, in the tick |
| `lib/payments/stripe-webhook.ts` (new); `app/api/webhooks/stripe/route.ts` | Shared webhook steps, taken out of the existing route |
| `lib/payments/stripe-billing.ts`, `app/api/webhooks/stripe-billing/route.ts` (new) | Checkout, portal, sync |

---

### Task 1: Database

**Files:** Create `supabase/migrations/20261225100000_v15_subscriptions.sql`, `supabase/tests/subscriptions.sql`. Modify `lib/database.types.ts`.

**Interfaces (produces):**
- `subscriptions`: drop `plan`, `status`, `billing_provider` (0 rows, no code reads them). Add `price_minor int check (price_minor between 100 and 1000000)`, `reminder_stage smallint not null default 0`, `reminder_for timestamptz`, `reminder_at timestamptz`, `auto_suspended_at timestamptz`, `stripe_livemode boolean`, `stripe_checkout_id text`. Check: a price needs a `current_period_end`.
- `subscription_payments`: `id uuid`, `studio_id` (cascade), `amount_minor int > 0`, `currency text`, `months smallint null`, `method text in ('wave','orange_money','mtn_momo','moov_money','bank_transfer','cash','card')`, `reference text`, `paid_until timestamptz`, `stripe_invoice_id text unique`, `recorded_by uuid` (set null), `created_at`. Index `(studio_id, created_at desc)`. RLS: owners read (`is_owner`).
- Both tables: revoke all from `anon`; `authenticated` keeps `select` only (today it holds update rights and only RLS stops it).
- `admin_log.action` also accepts `set_price`, `mark_paid`, `auto_suspend`, `auto_reopen`.

| Function | Who | Does |
|---|---|---|
| `admin_set_subscription(p_studio uuid, p_price_minor int, p_due date) returns text` | authenticated, `admin_check()` | Null price = free. Stores `p_due` as midnight in the studio's zone. Errors `not_opened_yet`, `pays_by_card`, `date_past` |
| `admin_mark_paid(p_studio uuid, p_due timestamptz, p_months int, p_method text, p_reference text) returns text` | same | `p_due` = the date the admin saw; if it moved, `already_recorded`. Months 1–12, amount = price × months. Errors `no_price`, `pays_by_card`, `invalid` |
| `billing_suspend(p_studio uuid, p_due timestamptz) returns boolean` | service_role | Closes only if the studio is live, priced, still on `p_due`, 14 days past it, and `reminder_stage = 3` for that date with `reminder_at` ≥ 7 days old. Sets `auto_suspended_at` and stage 4 |
| `billing_try_reopen(p_studio uuid) returns text` | service_role | `open`, `reopened` or `still_closed` |
| `billing_card_sync(p_studio uuid, p_customer text, p_subscription text, p_livemode boolean, p_paid_until timestamptz, p_payments jsonb) returns text` | service_role | Null subscription = card ended. The date only moves forward (`greatest`). Payments `[{invoice, amount_minor, currency, paid_until, paid_at}]` insert once per invoice |

The first two and the last answer with what `billing_try_reopen` returns. It acts only when `auto_suspended_at` is set and the studio is free or less than 14 days late. It runs the status change in its own `begin … exception` block, so a refused go-live check (`payments_not_connected`, `setup_incomplete`) returns `still_closed` and never undoes the payment. Reopening clears `auto_suspended_at`. Every write locks the subscription row first.

`admin_reopen_studio` is replaced: it raises `unpaid` if `auto_suspended_at` is set and the 14 days are over; otherwise it works as before and clears `auto_suspended_at`.

Next due date, in the studio's zone so that DST doesn't move it:
```sql
base := case when s.current_period_end + interval '14 days' <= now()
             then date_trunc('day', now() at time zone tz) else s.current_period_end at time zone tz end;
next := (base + make_interval(months => p_months)) at time zone tz;
```

- [ ] **Step 1: Write `supabase/tests/subscriptions.sql`**, in the style of `platform_admin.sql` (its own fixtures with slugs `bill-…`, prints RESULT, rolls back). Expected line, also in the header:
```
price_before_opening:not_opened_yet price_set:open due_is_local_midnight:ok stranger_sets_price:denied owner_sets_price:denied
owner_updates_row:denied owner_reads:1 staff_reads:0 anon_reads:denied date_past:date_past late_keeps_its_date:open
mark_paid:open one_month_later:ok paid_twice:already_recorded payments:1 three_months_amount:ok dst_midnight:ok jan31:feb_end
suspend_too_early:false suspend_without_warning:false suspend_fresh_warning:false suspend_ok:true suspend_again:false suspend_free:false
suspend_after_payment:false admin_reopens_unpaid:unpaid paid_reopens:reopened paid_from_today:ok
manual_suspension_then_paid:suspended paid_cannot_reopen:still_closed payment_kept:1 reopens_once_fixed:reopened free_reopens:reopened
card_sync:open card_locks_price:pays_by_card card_locks_paid:pays_by_card card_invoice_twice:1 card_date_never_back:ok
card_ended_keeps_date:ok service_functions_for_owner:denied logged:auto_reopen+auto_suspend+mark_paid+set_price
```
`suspend_after_payment`: `billing_suspend` called with the date from before the payment. `dst_midnight`: Europe/Paris, due 15 March + 1 month is midnight on 15 April.
- [ ] **Step 2: Run it alone** through `execute_sql`. Expected: fails, `column "price_minor" … does not exist` or `function … does not exist`.
- [ ] **Step 3: Write the migration.**
- [ ] **Step 4: Dry run** migration + test in one call. Expected: every outcome equals the header.
- [ ] **Step 5: Run `platform_admin.sql` the same way** after the migration text (it replaces `admin_reopen_studio`). Expected: its header line.
- [ ] **Step 6: Apply** as `v15_subscriptions`, patch `lib/database.types.ts`, run the security advisors. Expected: nothing new about these tables. `npm run typecheck` passes.
- [ ] **Step 7: Commit** `feat: subscription prices, payments and closing in the database`.

### Task 2: Rules and reads

**Files:** Create `lib/billing-rules.ts`, `lib/billing.ts`. Test `tests/billing-rules.test.ts`.

**Interfaces (produces):**
```ts
export type Billing = { priceMinor: number | null; due: Date | null; card: boolean; autoSuspended: boolean };
export type BillingState = "free" | "ok" | "soon" | "late" | "closed";
export function billingState(b: Billing, now: Date): BillingState;
export type Sent = { stage: number; for: Date | null; at: Date | null };
export function dueStage(b: Billing, sent: Sent, now: Date): 0 | 1 | 2 | 3 | 4; // 0 = nothing to do
export const closesOn: (due: Date) => Date;                                     // due + 14 days
export function firstDue(wentLiveAt: Date, now: Date, timezone: string): string; // "YYYY-MM-DD"
// lib/billing.ts, server-only
export type SubscriptionView = Billing & { customer: string | null };
export async function readBilling(supabase: SupabaseClient<Database>, studioId: string): Promise<SubscriptionView>; // no row = free
export async function readPayments(supabase: SupabaseClient<Database>, studioId: string): Promise<{ amountMinor: number; currency: string; method: string; reference: string | null; paidUntil: Date; createdAt: Date }[]>; // latest 24
```
`card` = there is a `stripe_subscription_id` and `stripe_livemode` matches `stripeMode()`; an id made with the other kind of key is ignored, as for payment accounts.

- [ ] **Step 1: Write the failing tests.** With `due` = 2026-12-20T00:00Z and price 15000, by offset from `due`:

| Case | `billingState` | `dueStage` |
|---|---|---|
| −6 d, nothing sent | ok | 0 |
| −5 d, nothing sent | soon | 1 |
| −5 d, card | ok | 0 |
| 0, sent 1 | late | 2 |
| +23 h, card | ok | 0 |
| +24 h, card | late | 2 |
| +7 d, sent 2 | late | 3 |
| +14 d, sent 3 exactly 7 d ago | late | 4 |
| +14 d, sent 3 six days ago | late | 0 |
| +40 d, nothing sent | late | 3 |
| 0, sent 3 for an older due date | late | 2 |
| any, price null | free | 0 |
| any, auto-suspended | closed | 0 |

`firstDue`: live 2026-12-20, now 2026-12-24, Africa/Abidjan → `"2027-01-19"`; live 2026-10-01 → `"2027-01-23"`. A read error throws; it never reads as free.
- [ ] **Step 2: Run** `npx vitest run tests/billing-rules.test.ts`. Expected: FAIL, module not found.
- [ ] **Step 3: Implement both files.**
- [ ] **Step 4: Run again.** Expected: PASS.
- [ ] **Step 5: Commit** `feat: billing rules`.

### Task 3: Admin side

**Files:** Create `billing.tsx`, `billing-form.tsx`, `billing-actions.ts` in `app/admin/(panel)/studios/[slug]/`. Modify that `page.tsx`, its `actions.ts` (add `unpaid` to `REFUSALS`), `app/admin/(panel)/page.tsx`, `lib/admin.ts`, `lib/admin-rules.ts`, `fr.ts`, `en.ts`. Test `tests/admin-billing.test.ts`, `tests/admin-rules.test.ts`.

**Interfaces:**
- Consumes: Task 1 admin functions; `billingState`, `firstDue`, `readBilling`, `readPayments`.
- Produces: `setPrice(slug, state, form)`, `markPaid(slug, state, form)`: `Promise<BillingFormState>` with `{ done?: "saved" | "paid" | "reopened" | "still_closed"; error?: Refusal; at?: number }`. `AdminStudio` gains `billing: Billing` (one extra select in `listAdminStudios`; an admin session passes `is_owner`). `StudioFlag` gains `"unpaid"` for states `late` and `closed`.

Screen, under the facts, title « Abonnement »: price and « Prochain paiement le … », or « Gratuit ». Then two disclosures like `StatusForm`: « Modifier le tarif » (amount in units, blank = free; date, min today) and « Marquer comme payé » (months 1–12, default 1; method; reference; the total). Then the payment list. With a card: one line « Payé par carte. Pour changer le tarif, annulez d'abord l'abonnement dans Stripe. » and no forms. The studio list gets a price column from `lg`.

- [ ] **Step 1: Write the failing tests:** `"29,50"` EUR → `p_price_minor: 2950`; `"15000"` XOF → `15000`; `"15000,5"` XOF and `"-1"` → `invalid`, no rpc; blank → `null`; `markPaid` sends the hidden `due` value unchanged; `already_recorded` shows its own message; `reopened` calls `expireStudioHosts`, `paid` doesn't; both actions call `requireAdmin` first; `still_closed` shows « Paiement enregistré, mais le studio ne peut pas rouvrir : vérifiez son moyen de paiement, ses salles et ses horaires. »; `studioFlags` returns `unpaid`.
- [ ] **Step 2: Run them.** Expected: FAIL.
- [ ] **Step 3: Implement.** The forms keep typed values after a refusal (return `typed`, as the booking form does). The deploy order is safe: Task 1 is applied before this code ships.
- [ ] **Step 4: Run them, then all checks.** Expected: PASS, build OK.
- [ ] **Step 5: Commit** `feat: set a studio's price and record its payments`.

### Task 4: Owner side

**Files:** Create `app/d/[slug]/abonnement/page.tsx`. Modify `app/d/[slug]/layout.tsx`, `lib/env.ts`, `fr.ts`, `en.ts`, `docs/setup-checklist.md`. Test `tests/billing-page.test.ts`.

**Interfaces:**
- Consumes: Task 2.
- Produces: `platformPaymentNote(): string | null` in `lib/env.ts` (server env `PLATFORM_PAYMENT_NOTE`: the Wave / Orange Money number and name, or a link). Exported `BillingNotice({ slug, state, due, timezone })` in `app/d/[slug]/abonnement/notice.tsx`.

The page: state, price per month, next date, how to pay, past payments. XOF, or EUR before Task 7: the note, plus « Indiquez {slug} en référence. »; without a note, « Contactez-nous pour payer. ». An `https://` note is a link. Staff get the "owner only" line the other settings pages show. Menu link « Abonnement » (lucide `ReceiptText`) for owners, after « Paiement ».

Notices at the top of the dashboard, owners only, linking to the page: `late` → « Abonnement impayé. Sans paiement, la réservation en ligne fermera à partir du {date}. »; `closed` → « Réservation en ligne fermée : abonnement impayé. Vos réservations existantes restent valables. ». Staff of a closed studio keep today's text, and so does an owner whose studio the admin suspended.

- [ ] **Step 1: Write the failing tests:** each state's line; staff see no amount and `readBilling` isn't called for them; an admin-suspended studio shows `fr.closed.dashboard`; the note as text and as a link; a `javascript:` note is never a link.
- [ ] **Step 2: Run.** Expected: FAIL.
- [ ] **Step 3: Implement.** A billing read error in the layout is logged and shows no notice: it must not take the dashboard down.
- [ ] **Step 4: Run all checks**, then look at the page on :3000 at 375 px and desktop, light and dark, as the owner of `test-run-w6`.
- [ ] **Step 5: Commit** `feat: the owner's subscription page and notices`.

### Task 5: Reminders and closing

**Files:** Create `lib/billing-jobs.ts`. Modify `lib/reminders.ts`, `lib/onboarding-reminders.ts`, `fr.ts`, `en.ts`, `scripts/email-samples.mjs`. Test `tests/billing-jobs.test.ts`, `tests/tick-run.test.ts`.

**Interfaces:**
- Consumes: `dueStage`, `billing_suspend`, `billing_try_reopen`, `renderLinkEmail`, `deliver`, `revalidateStudioHosts(id, slug, admin)`.
- Produces: `runBilling(now: Date, admin?: AdminClient, refreshCard?: (studioId: string) => Promise<void>): Promise<{ reminded: number; closed: number }>`. `ownerEmails(admin, studioId): Promise<{ id: string; email: string }[]>`, taken out of `mailOwners` in `lib/onboarding-reminders.ts`, which then uses it. `TickResult` gains `billed` and `closed`.

For each priced, live studio whose stage is due:
1. If a card pays, `refreshCard` first, read the row again and recompute: a missed webhook must never close a paying studio. If the refresh fails, skip the studio.
2. Stages 1–3: claim by updating `reminder_stage`, `reminder_for`, `reminder_at` where the date and the old stage are unchanged; send; if no owner got it (`failed` or `skipped`), give the old values back. Idempotency key `billing:{studioId}:{due ISO}:{stage}:{userId}`.
3. Stage 4: `billing_suspend`; if true, refresh the public pages, then send the closing email.

Then `billing_try_reopen` for every studio with `auto_suspended_at` that is no longer 14 days late; refresh its pages if `reopened`. Off when `only === "stripe"`.

Emails (button « Voir mon abonnement » → `/d/{slug}/abonnement`; reply-to `PLATFORM_EMAIL_ALERT`):

| Stage | Subject | Text |
|---|---|---|
| 1 | Votre abonnement se renouvelle le {date} | {montant} à régler d'ici le {date} pour {studio}. |
| 2 | Votre abonnement est à régler | {montant} à régler pour {studio}. La réservation en ligne reste ouverte 14 jours après l'échéance. |
| 2, card | Votre carte n'a pas pu être débitée | Le paiement de {montant} pour {studio} n'est pas passé. Mettez votre carte à jour. |
| 3 | La réservation en ligne va fermer | Sans paiement, les réservations en ligne de {studio} fermeront à partir du {date}. Les réservations existantes restent valables. |
| 4 | La réservation en ligne est fermée | L'abonnement de {studio} est impayé. Elle rouvre dès réception du paiement. Les réservations existantes restent valables. |

The stage 3 date is `closesOn(due)` or today + 7 days, whichever is later.

- [ ] **Step 1: Write the failing tests** with `fakeDb`: stage and text per case; claim lost → nothing sent; all sends fail → stage given back; `skipped` → given back; stage 4 without `billing_suspend` true → no email, no page refresh; card refreshed and now paid → nothing; `refreshCard` throws → nothing, and the next studio still runs; suspended and draft studios are not queried; `still_closed` studio retried; `runTick(now, "stripe")` never calls it.
- [ ] **Step 2: Run.** Expected: FAIL.
- [ ] **Step 3: Implement.** Until Task 6, `runTick` passes no `refreshCard`; a card studio without one is skipped.
- [ ] **Step 4: Run all checks**, and look at the five emails with `node scripts/email-samples.mjs <folder>`.
- [ ] **Step 5: Commit** `feat: subscription reminders, closing and reopening`.

**Abidjan can be charged from here.** Stop and ask the user whether to push now or after the card part.

### Task 6: Stripe sync and webhook

**Files:** Create `lib/payments/stripe-webhook.ts`, `lib/payments/stripe-billing.ts`, `app/api/webhooks/stripe-billing/route.ts`. Modify `app/api/webhooks/stripe/route.ts`, `lib/reminders.ts`. Test `tests/stripe-billing.test.ts`; `tests/stripe-webhook.test.ts` must pass **unchanged**.

**Interfaces (produces):**
```ts
// stripe-webhook.ts: signature, live/test check, log, duplicate, retry on failure; moved from the existing route
export type StripeHandler = (admin: AdminClient, event: Stripe.Event) => Promise<unknown>;
export async function receiveStripe(request: Request, o: {
  secret: string | undefined; accepts: (event: Stripe.Event) => boolean; handlers: Partial<Record<Stripe.Event["type"], StripeHandler>>;
}): Promise<Response>;
// stripe-billing.ts
export async function syncSubscription(admin: AdminClient, subscriptionId: string): Promise<void>;
export async function refreshCard(admin: AdminClient, studioId: string): Promise<void>;
```
The new route uses `STRIPE_BILLING_WEBHOOK_SECRET`, accepts only events **without** `event.account` (the old route: only with one), and handles `checkout.session.completed` (mode `subscription`), `customer.subscription.updated`, `customer.subscription.deleted`, `invoice.paid`. Each finds the subscription id (for an invoice: `parent.subscription_details.subscription`) and calls `syncSubscription`.

`syncSubscription` asks Stripe rather than trusting the event, so order and repeats don't matter:
- Studio = `subscription.metadata.studio_id`. None: ignore, it isn't ours.
- **Paid up to = the latest `lines.data[].period.end` among the subscription's `paid` invoices** (`invoices.list({ subscription, status: "paid", limit: 24 })`). Never `items.data[].current_period_end`: Stripe moves it when the period turns, paid or not. A free start gives a paid invoice of 0 that ends with the trial, so it needs no special case.
- Payments = those invoices with `amount_paid > 0`.
- `incomplete`: do nothing. `canceled`, `incomplete_expired`: pass a null subscription, but only if it is the stored one. Anything else keeps the card.
- Another live subscription is already stored: cancel the new one, and email `PLATFORM_EMAIL_ALERT` with the studio and both ids, so a charge can be refunded by hand.
- `reopened` → `revalidateStudioHosts(id, slug, admin)`.

- [ ] **Step 1: Write the failing tests:** renewal failed (`past_due`, `current_period_end` next month, last paid invoice ends at the old date) → the old date is sent; paid renewal → new date and one payment; trial start → trial end, no payment; `canceled` for an old id → no write; second live subscription → cancelled + alert, the stored one untouched; no metadata → no write; a Connect event on the billing route and a platform event on the old one → `ignored`; wrong mode → `ignored`; Stripe down → 500 and the event stays unprocessed.
- [ ] **Step 2: Run.** Expected: FAIL.
- [ ] **Step 3: Move the shared steps** into `receiveStripe`. Run `tests/stripe-webhook.test.ts`. Expected: PASS, unchanged.
- [ ] **Step 4: Implement the rest**; pass `refreshCard` to `runBilling` in the tick.
- [ ] **Step 5: Run all checks. Commit** `feat: card subscriptions follow Stripe's paid invoices`.

### Task 7: Paying by card

**Files:** Create `app/d/[slug]/abonnement/actions.ts`, `card.tsx`, `retour/route.ts`. Modify the page, `lib/payments/stripe-billing.ts`, `fr.ts`, `en.ts`. Test `tests/billing-checkout.test.ts`.

**Interfaces (produces):**
```ts
export function trialEnd(due: Date, now: Date): number | undefined; // unix seconds
export async function openCheckout(admin: AdminClient, s: { studioId: string; slug: string; name: string; email: string }): Promise<string>;
export async function openPortal(customer: string, slug: string): Promise<string>;
```
- `trialEnd`: Stripe refuses a trial under 48 h. Due in over 49 h → `due`; due sooner but still ahead → now + 49 h, so no paid day is lost; past → `undefined`, charged at once.
- `openCheckout`: EUR and a price only, else throws. If `stripe_checkout_id` is a session still `open`, expire it; if `complete`, sync it, and if a card now pays, return the page's own address (a studio that cancelled goes on and can subscribe again). Then create: `mode: "subscription"`, `allowed_payment_method_types: ["card"]`, monthly `price_data` in EUR at `price_minor`, `adaptive_pricing` off, `locale: "fr"`, the stored customer if same mode, else `customer_email`, `subscription_data: { metadata: { studio_id }, trial_end }`. Store the new session id **where the old one is unchanged**; if another tab won, expire ours and throw.
- `retour`: `getStudioContext` + owner; retrieves `session_id`, checks the stored session id matches, syncs, redirects to the page. Localhost works without a webhook.
- Actions `payByCard(slug)`, `manageCard(slug)`: owner only, refused for `asAdmin` (support must not enter a card for someone).
- Page, EUR: « Payer par carte » and, when free days remain, « Premier paiement le {date}. »; with a card: « Payé par carte » and « Gérer la carte ou annuler » (portal).

- [ ] **Step 1: Write the failing tests:** `trialEnd` at +30 d, +49 h 1 min, +10 h, −1 h; staff, support and XOF refused; the old open session is expired before a new one is made; a completed one makes no second subscription; after a cancellation, a new checkout opens; losing the race expires ours; `retour` with another studio's session changes nothing; the portal uses the stored customer only.
- [ ] **Step 2: Run.** Expected: FAIL.
- [ ] **Step 3: Implement.**
- [ ] **Step 4: Run all checks. Commit** `feat: pay the subscription by card`.

### Task 8: Try it, write it down

- [ ] **Step 1: `docs/setup-checklist.md`, section 7.** For the user: `PLATFORM_PAYMENT_NOTE` on Vercel. In the Stripe sandbox, then live: save the customer portal settings (card update on, cancel **at period end**, plan changes off); failed payments: retry, then cancel the subscription; turn on receipt emails; add the webhook `https://studio.12isk.xyz/api/webhooks/stripe-billing` for **your account** with the four events, and its secret as `STRIPE_BILLING_WEBHOOK_SECRET`. Before the first live French studio: the platform account must be activated, and ask an accountant about VAT and invoices.
- [ ] **Step 2: Sandbox run on `sandbox-paris`**, with `stripe listen --events checkout.session.completed,customer.subscription.updated,customer.subscription.deleted,invoice.paid --forward-to localhost:3000/api/webhooks/stripe-billing`. The user sets the price in the admin and pays with a Stripe test card. Check first that the invoice of 0 for the free days really ends with the trial (`lines.data[].period.end`): the sync relies on it. Then: free days kept, page says paid by card, admin form locked, portal cancel, date kept. Then a failed renewal with a Stripe test clock, through `syncSubscription` only.
- [ ] **Step 3: Manual run on `test-run-w6`:** the user sets a price and records a payment. The closing itself is proved by the SQL test and `tests/billing-jobs.test.ts`; don't move real dates to force it.
- [ ] **Step 4: Fresh Opus review** of the branch with the Review Focus. Fix Important findings test-first.
- [ ] **Step 5: Docs:** `CLAUDE.md` (guards, layout, Pending), vault hub, `Platform Admin & Billing.md`, Build Log, tick `8-Week Plan.md`. Commit. Ask before pushing.
- [ ] **Step 6: After the push:** live pages load, both webhook routes answer 400 to an unsigned call, the tick answers 200 with `billed` and `closed`. Take the test price off `test-run-w6` and `sandbox-paris` (ask first).
