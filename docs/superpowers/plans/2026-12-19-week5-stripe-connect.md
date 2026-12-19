# Week 5: Stripe Connect Deposits, Webhook, Reconciliation, Refund Alerts Implementation Plan

> **For agentic workers:** REQUIRED SUB-SKILL: Use superpowers:executing-plans to implement this plan task-by-task (native execution, then one fresh Opus review of the whole branch; fix its Important findings). Steps use checkbox (`- [ ]`) syntax for tracking.

**Goal:** A French studio connects its own Stripe account, guests pay the deposit by card on Stripe's page, the booking confirms itself, refunds go back to the card without staff, and refunds nobody handled trigger an alert.

**Architecture:** A `stripe` adapter joins `lib/payments/` behind the existing `PaymentProvider` interface. Payments are direct charges on the studio's connected account, through a hosted Checkout Session. One function, `settleCheckout()`, turns a paid session into a confirmed booking; the webhook, the guest's return page and the tick all call it, so a lost webhook changes nothing. Refund rows already land as `pending` for online payments; a new tick job sends them to Stripe.

**Tech Stack:** Next.js 16 route handlers and server actions, Supabase Postgres, Zod 4, Vitest. One new dependency: `stripe` (npm, 23.x on 2026-12-19). Reason for the PR: signature checks, typed Accounts v2 calls and idempotent retries are not worth hand-writing for code that moves money.

**Spec:** `CLAUDE.md` (Money, Tenant isolation, No double bookings), vault `studio-booking/8-Week Plan.md` week 5, vault `studio-booking/Stripe Connect.md`, and the decisions below.

## Decisions (user, 2026-12-19)

1. **Accounts v2, full dashboard.** The studio pays Stripe's fees and Stripe covers unrecovered losses. Stripe says these responsibilities can't be changed later on an account.
2. **10-minute hold** (`studios.hold_minutes`). Checkout can't expire in under 30 minutes, so the tick closes the session once the hold is over.
3. **Card only** when Stripe is active. Manual payment is used only when it isn't. This is already `activeAccount()`'s order.
4. **Refund alerts:** one email to the studio at 48 h, one to the platform admin at 7 days.

## Global Constraints

- **The database is live.** Localhost and production share it. Never touch `demo-abidjan` rows: every test uses the sandbox studio from Task 1. Ask before deleting anything and before every push (a push to `main` deploys).
- **Test and live never mix.** `payment_accounts.stripe_livemode` records which kind of key made the account. Every Stripe read, write or job ignores accounts whose mode differs from the current key. Production has no Stripe key until the user adds a live one, so nothing changes there before that.
- Secrets: `STRIPE_SECRET_KEY`, `STRIPE_WEBHOOK_SECRET` in env only; the user pastes them. Never print them. `PLATFORM_ALERT_EMAIL` is an env var too (`platform_admins` is empty today).
- No platform fee: never send `application_fee_amount`.
- Checkout: `mode: "payment"`, `allowed_payment_method_types: ["card"]` (so no payment settles days later; stripe 23 removed `payment_method_types`), `adaptive_pricing: { enabled: false }`, `expires_at` = now + 31 min, `customer_email` = guest email, `locale` = studio locale, `metadata: { booking_id, reference }` on both the session and its payment intent. Nothing else about the guest goes to Stripe.
- Every Stripe write has an idempotency key: `account:<studio_id>:<live|test>`, `checkout:<booking_id>`, `refund:<refund_id>` (then `:<attempt>` on retries: Stripe replays a stored error under the same key).
- Only `apply_payment_success()` moves a booking out of `hold`.
- Amounts stay integer minor units. Stripe is offered only to studios with `country = 'FR'` and `currency = 'EUR'`.
- Copy in `lib/i18n/fr.ts` first, then `en.ts`. Dashboard and guest pages follow the "control room" rules in `CLAUDE.md`.
- Migrations live in `supabase/migrations/`, with grants, applied with the Supabase MCP to `mvkwmutuwdlaefspuguq`; then hand-patch `lib/database.types.ts`. SQL tests roll back and print RESULT.
- Out of scope: Apple Pay domain setup, disputes (the studio handles them in its Stripe dashboard), payouts, studio subscriptions, CinetPay, letting the guest choose between card and manual.

## Review Focus

1. **Guest pays after the hold ended and someone else took the slot:** they get a refund, not a second confirmed booking. Covered by the existing `late_payment` path; pinned in Task 4 (`settleCheckout` returns `refund_late_payment` and sends no confirmation).
2. **Guest pays after the session started:** refunded, never confirmed. `apply_payment_success()` would confirm it today. Test: Task 1 SQL.
3. **The webhook arrives twice, or fails halfway:** one confirmation, one email, and a failed delivery is processed again on Stripe's retry. Tests: Task 4.
4. **Guest presses Back on Stripe's page:** their own hold would make the slot look taken. They land on a page with « Reprendre le paiement ». Test: Task 5.
5. **Partial refund retried more than 24 h after a timeout:** Stripe may have dropped the idempotency key, so a blind retry could pay twice. The job looks for an existing refund first. Test: Task 6.

## File Structure

| File | Responsibility |
|---|---|
| `lib/payments/stripe-client.ts` (new) | `stripeMode()`, `stripeClient()` |
| `lib/payments/stripe.ts` (new) | Adapter: Checkout, refund |
| `lib/payments/stripe-account.ts` (new) | Create, link and refresh the connected account |
| `lib/payments/settle.ts` (new) | Paid session → booking + email |
| `lib/payments/stripe-jobs.ts` (new) | Tick jobs: close/reconcile checkouts, send refunds |
| `lib/refund-alerts.ts` (new) | Tick job: 48 h and 7-day alerts |
| `app/api/webhooks/stripe/route.ts` (new) | Verify, log, dispatch |
| `app/s/[host]/reserver/retour/page.tsx` (new) | Where the guest lands after Stripe |
| `app/d/[slug]/paiement/stripe-card.tsx`, `stripe/route.ts` (new) | Connect card, return/refresh handler |
| `lib/payments/{index,types}.ts`, `lib/reminders.ts`, `lib/public-booking.ts`, `app/s/[host]/reserver/{actions.ts,details-form.tsx}`, i18n, email templates | Modified |

---

### Task 0: Stripe sandbox ready (user steps)

- [ ] **Step 1:** The user enables Connect in "12isk sandbox" (Dashboard → Connect), and Accounts v2 if the Dashboard asks for it.
- [ ] **Step 2:** The user puts the sandbox secret key in the clone's `.env.local` as `STRIPE_SECRET_KEY`, and `PLATFORM_ALERT_EMAIL`. They install the Stripe CLI, which is missing on this machine (`winget install Stripe.StripeCli`), and run `stripe login` on the sandbox.
- [ ] **Step 3:** Run `npm install stripe`. Then read the installed types for `v2.core.accounts.create`, `v2.core.accounts.retrieve` and `v2.core.accountLinks.create` in `node_modules/stripe`. If a field name differs from Task 3, the types win; correct the plan.
- [ ] **Step 4:** Add the three variables to `docs/setup-checklist.md` section 6, replacing its "Standard accounts" line with "Accounts v2, full dashboard".

### Task 1: Database and sandbox studio

**Files:** Create `supabase/migrations/20261219100000_v9_stripe.sql`, `supabase/tests/stripe.sql`, `supabase/seed-sandbox-fr.sql`. Modify `lib/database.types.ts`.

**Produces:** columns `payment_accounts.stripe_livemode boolean`, `payments.checkout_closed_at timestamptz`, `refunds.studio_alerted_at timestamptz`, `refunds.admin_alerted_at timestamptz`; `apply_payment_success()` also returns `'refund_late_started'`.

- [ ] **Step 1: Write `supabase/tests/stripe.sql`**, same shape as `manual_deposits.sql`. Expected RESULT:

```
in_time:confirmed again:duplicate expired_free:confirmed
slot_taken:refund_late_payment/pending started:refund_late_started/pending booking:expired
stripe_needs_mode:check owner_writes_stripe:denied
```

- [ ] **Step 2:** Run it with the MCP. Expected: it fails because `stripe_livemode` doesn't exist.
- [ ] **Step 3: Write the migration.**
  - Add the four columns, plus `check (provider <> 'stripe' or (stripe_account_id is not null and stripe_livemode is not null))` on `payment_accounts`.
  - Partial index on `payments (created_at) where provider = 'stripe' and checkout_closed_at is null`.
  - Replace `apply_payment_success()`. Keep the body, and after locking the booking add: if its status is `hold` or `expired` and `lower(during) <= now()`, set a `hold` to `expired`, call `queue_refund(v_b.id, 'late_payment', 100)` and return `'refund_late_started'`. Keep the same revokes, and grant execute to `service_role` explicitly.
  - Check whether `email_log.kind` has a check constraint. If it does, add `refund_overdue` and `refund_overdue_admin`.
- [ ] **Step 4:** Apply it, patch `lib/database.types.ts`, then run `stripe.sql`, `manual_deposits.sql`, `requests_cancellations.sql` and `rls_guards.sql`. Expected: each RESULT equals its file header.
- [ ] **Step 5: Write `seed-sandbox-fr.sql`:** studio `sandbox-paris` « Studio Test Paris », `FR`, `EUR`, `Europe/Paris`, `instant`, one room, one hourly service at 4000 (40 €), opening hours, idempotent like `seed.sql`. **Ask the user before applying it to the live database**, and add them as its owner. Don't add a Vercel domain, so it stays reachable only at `sandbox-paris.localhost:3000`.
- [ ] **Step 6:** `npm run typecheck`, then commit.

### Task 2: Client and account choice

**Files:** Create `lib/payments/stripe-client.ts`, `tests/stripe-client.test.ts`. Modify `lib/payments/types.ts`, `lib/payments/index.ts`, `lib/public-booking.ts`, `app/s/[host]/reserver/{page.tsx,actions.ts}`, `tests/payments.test.ts`.

**Produces:**
- `stripeMode(key?: string): "live" | "test" | null`, default `process.env.STRIPE_SECRET_KEY`
- `stripeClient(): Stripe`, throws `stripe_not_configured` without a key
- `PaymentAccount` gains `stripe_account_id: string | null; stripe_livemode: boolean | null`
- `activeAccount(accounts: PaymentAccount[], mode: "live" | "test" | null): PaymentAccount | null`

- [ ] **Step 1: Failing tests**

```ts
expect(stripeMode("sk_live_x")).toBe("live");
expect(stripeMode("rk_test_x")).toBe("test");
expect(stripeMode("")).toBeNull();
expect(stripeMode("pk_test_x")).toBeNull();

const card = acc({ id: "st", provider: "stripe", stripe_account_id: "acct_1", stripe_livemode: false });
expect(activeAccount([acc({ id: "m" }), card], "test")?.id).toBe("st");
expect(activeAccount([acc({ id: "m" }), card], "live")?.id).toBe("m"); // sandbox account in production
expect(activeAccount([card], null)).toBeNull();
expect(activeAccount([acc({ id: "m" }), { ...card, charges_enabled: false }], "test")?.id).toBe("m");
```

- [ ] **Step 2:** Run `npx vitest run tests/stripe-client.test.ts tests/payments.test.ts`. Expected: FAIL.
- [ ] **Step 3:** Implement. Create `lib/payments/stripe.ts` with `id: "stripe"` and both methods throwing `provider_not_implemented` (Tasks 4 and 6 fill them in), register it in `ADAPTERS`, and add the mode filter to `activeAccount`. Add the two columns to the select in `loadPaymentAccounts`. Callers pass `stripeMode()` outside the cached function, so the mode is never cached.
- [ ] **Step 4:** Tests, typecheck and lint pass. Commit.

### Task 3: The owner connects Stripe

**Files:** Create `lib/payments/stripe-account.ts`, `app/d/[slug]/paiement/stripe-card.tsx`, `app/d/[slug]/paiement/stripe/route.ts`, `tests/stripe-account.test.ts`. Modify `app/d/[slug]/paiement/{page.tsx,actions.ts}`, i18n.

**Produces:**
- `accountState(a: Stripe.V2.Core.Account): { chargesEnabled: boolean; detailsSubmitted: boolean }`: charges are enabled only when `configuration.merchant.capabilities.card_payments.status === "active"`; details are submitted when no requirement entry is currently due or past due.
- `startStripeConnect(studio: { id; slug; name; contactEmail: string | null }, ownerEmail: string): Promise<string>` returns the onboarding URL
- `refreshStripeAccount(stripeAccountId: string): Promise<void>` re-reads the account, updates the row and `last_checked_at`, and refreshes the studio's public pages

- [ ] **Step 1: Failing tests** with a fake Stripe client and `fakeDb`: `active` → enabled; `pending` and `restricted` → not enabled; a second click on an unfinished account makes a new link but no new account; a stored `test` account with a `live` key is replaced by a new account with `charges_enabled: false`; a CI studio is refused with `country_not_supported`.
- [ ] **Step 2:** Run them. Expected: FAIL.
- [ ] **Step 3: Implement.** Account create: `contact_email` (studio's, else the owner's), `display_name`, `dashboard: "full"`, `identity.country: "fr"`, `defaults.currency: "eur"`, `defaults.responsibilities: { fees_collector: "stripe", losses_collector: "stripe" }`, `configuration.merchant.capabilities.card_payments.requested: true`. Account link: `use_case: { type: "account_onboarding", account_onboarding: { return_url, refresh_url } }` (stripe 23.4.0 has no `configurations` field here), `return_url` = `<appUrl>/d/<slug>/paiement/stripe?etape=retour`, `refresh_url` = same with `etape=reprendre`. Write the row with the service client, only after `getStudioContext` says `owner`.
- [ ] **Step 4:** `stripe/route.ts` (GET, owner only): `retour` refreshes the account and redirects to `/d/<slug>/paiement`; `reprendre` makes a new link and redirects to Stripe.
- [ ] **Step 5:** The card sits above the manual form, for FR studios when `stripeMode()` isn't null. Three states: « Connecter Stripe »; « Terminer l'inscription »; « Paiement par carte actif » with a link to `https://dashboard.stripe.com`. When active, the manual form carries the note « Utilisé seulement si le paiement par carte n'est pas disponible. »
- [ ] **Step 6:** In the browser, on `sandbox-paris`: connect, finish Stripe's test onboarding (the user fills in Stripe's form), return. Expected: « Paiement par carte actif », and the row has `charges_enabled = true`, `stripe_livemode = false`. Check that `/d/demo-abidjan/paiement` shows no Stripe card.
- [ ] **Step 7:** Tests, typecheck, lint. Commit.

### Task 4: Pay by card and confirm

**Files:** Create `lib/payments/settle.ts`, `app/api/webhooks/stripe/route.ts`, `tests/stripe-checkout.test.ts`, `tests/settle.test.ts`, `tests/stripe-webhook.test.ts`. Modify `lib/payments/{stripe,types}.ts`, `app/s/[host]/reserver/{actions.ts,details-form.tsx}`, i18n.

**Produces:**
- `DepositRequest` gains `returnUrl: string; label: string; locale: "fr" | "en"`
- `stripeProvider.createDeposit` returns `{ kind: "redirect", redirectUrl: session.url, providerRef: session.id }`
- `settleCheckout(admin: AdminClient, session: Stripe.Checkout.Session, stripeAccountId: string): Promise<"confirmed" | "pending_approval" | "duplicate" | "refund_late_payment" | "refund_late_started" | "unpaid" | "unknown">`

- [ ] **Step 1: Failing tests for `createDeposit`:** called with `{ stripeAccount: "acct_1", idempotencyKey: "checkout:b1" }`; `unit_amount` 1200 and `eur`; `allowed_payment_method_types` is `["card"]`; `expires_at` is 31 min ahead; no `application_fee_amount`; guest phone and name appear nowhere in the parameters.
- [ ] **Step 2: Failing tests for `settleCheckout`:**
  - `payment_status: "unpaid"` → `unpaid`, no RPC
  - no payment with this `provider_ref`, or its studio's `stripe_account_id` differs from the one given → `unknown`, no RPC
  - amount or currency differs from the payment row → throws `amount_mismatch`, no RPC
  - paid → calls `apply_payment_success` with the payment intent id and method `card`, stamps `checkout_closed_at`, sends `booking_confirmed`, or `request_received` for a request studio
  - `duplicate` → still sends the email for the booking's current status (`email_log` removes a real duplicate), so a crash between the RPC and the email heals on retry
  - `refund_late_payment` and `refund_late_started` → no confirmation email
- [ ] **Step 3: Failing tests for the webhook:** no secret → 503; bad signature → 400 and nothing written; new event → row in `webhook_events`, then processed, `processed_at` set, 200; same event with `processed_at` set → 200 and nothing runs; same event with `processed_at` null → runs again; handler throws → `error` stored, 500; `event.livemode` differs from the key's mode → 200, ignored. Build signatures with `stripe.webhooks.generateTestHeaderString`.
- [ ] **Step 4:** Run the three files. Expected: FAIL.
- [ ] **Step 5: Implement.** The route reads `await request.text()` before anything else. It handles `checkout.session.completed` → `settleCheckout(admin, session, event.account)`, `account.updated` → `refreshStripeAccount(event.account)`, and `refund.updated` / `refund.failed` → `applyRefundUpdate` from Task 6 (add those two cases in Task 6). Store only `{ id, type, account, object_id }` in `webhook_events.payload`, because full events contain guest details.
- [ ] **Step 6:** `createHold` passes `returnUrl` = `<origin>/reserver/retour?resa=<booking id>`. Build the origin from `requestStudioHost()`: `https`, or `http` plus the dev port for `*.localhost`. When the result is a redirect, `details-form.tsx` calls `window.location.assign(redirectUrl)` and shows « Redirection vers le paiement… » with a link in case nothing happens.
- [ ] **Step 7:** Run `stripe listen --forward-connect-to localhost:3000/api/webhooks/stripe` (the user pastes its secret into `.env.local`). Book on `sandbox-paris.localhost:3000` with Stripe's test card 4242 4242 4242 4242 and `delivered@resend.dev`. Expected: booking `confirmed`, payment `succeeded`, one `booking_confirmed` in `email_log`, the charge on the connected account, and no row in `/acomptes`.
- [ ] **Step 8:** Tests, typecheck, lint. Commit.

### Task 5: The guest comes back from Stripe

**Files:** Create `app/s/[host]/reserver/retour/page.tsx`, `lib/checkout-return.ts`, `tests/checkout-return.test.ts`. Modify i18n.

**Produces:** `returnView(b: { status: string; holdExpiresAt: string | null; session: "open" | "complete" | "expired" }, now: Date): "confirmed" | "requested" | "resume" | "checking" | "expired" | "refunded"`

- [ ] **Step 1: Failing tests:** `confirmed` → confirmed; `pending_approval` → requested; `hold`, time left, session open → resume; `hold`, session complete → checking; `hold` past its deadline with the session open → expired; `expired` with the session open or expired → expired; `expired` with the session complete → refunded.
- [ ] **Step 2:** Run them (FAIL), then implement.
- [ ] **Step 3:** The page finds the booking by the `resa` UUID **and** the host's studio, else `notFound()`. It retrieves the session and, if it's paid, calls `settleCheckout` itself, so the guest never waits for the webhook. It shows the `SessionTicket`, the reference and one message per view. « Reprendre le paiement » links to `session.url`. `checking` reloads itself every 3 s. Request data sits inside `<Suspense>`. Show no phone or email: the link could be shared.
- [ ] **Step 4:** In the browser: pay with `stripe listen` stopped → still confirmed. Press Back on Stripe → resume works. Wait 10 minutes → « Le délai est passé », with a link to pick a slot again. Check at 375 px.
- [ ] **Step 5:** Tests, typecheck, lint. Commit.

### Task 6: Close old checkouts, send refunds

**Files:** Create `lib/payments/stripe-jobs.ts`, `tests/stripe-jobs.test.ts`. Modify `lib/payments/stripe.ts`, `lib/reminders.ts`, `app/api/cron/tick/route.ts`, `app/api/webhooks/stripe/route.ts`.

**Produces:**
- `runCheckouts(now: Date, admin?, stripe?): Promise<number>`
- `runRefunds(now: Date, admin?, stripe?): Promise<number>`
- `applyRefundUpdate(admin, refund: Stripe.Refund, stripeAccountId: string): Promise<void>`
- `refundStatus(s: string | null): "succeeded" | "processing" | "failed"`: `succeeded` → succeeded; `pending`, `requires_action` → processing; `failed`, `canceled`, null → failed
- `TickResult` gains `checkouts: number; refunds: number`

- [ ] **Step 1: Failing tests for `runCheckouts`** (payments with `checkout_closed_at` null, 50 per tick, accounts of the current mode only):
  - session paid → `settleCheckout` (the lost-webhook case)
  - session open and hold running → left alone
  - session open and hold over → `sessions.expire`, then stamped
  - `expire` refused because the guest just paid → not stamped, settled on the next tick
  - session expired → stamped
- [ ] **Step 2: Failing tests for `runRefunds`:**
  - `pending` refund → `refunds.create` with the payment intent, the amount, `metadata.refund_id` and key `refund:<id>`
  - `attempts > 0` → first lists the payment intent's refunds, and adopts one with the same `metadata.refund_id` instead of creating another
  - Stripe answers `pending` (the studio's balance is too low) → `processing`, not shown to staff
  - network error → `attempts + 1` and `last_error`; the 5th failure → `failed`, which the existing queue shows
  - `processing` for over 24 h → retrieved again
  - manual payments and other-mode accounts → never touched
- [ ] **Step 3: Failing tests for `applyRefundUpdate`:** finds the row by `metadata.refund_id` and the connected account; unknown refund (made in the studio's Stripe dashboard) → no change; `manual_done` never changes back.
- [ ] **Step 4:** Run them (FAIL), implement, and add both jobs to `runTick`. Add `?only=stripe` to the tick route so local tests run these two jobs without sending the live studio's reminders.
- [ ] **Step 5:** Check it in the sandbox with `curl` on `?only=stripe`: cancel a paid booking from `/mes-reservations` → refund `succeeded` and visible in Stripe. Repeat with the 50 % rule. Abandon a checkout for 10 minutes → its session is `expired` in Stripe.
- [ ] **Step 6:** Tests, typecheck, lint. Commit.

### Task 7: Refund wording and alerts

**Files:** Create `lib/refund-alerts.ts`, `tests/refund-alerts.test.ts`. Modify `lib/email/{templates,send}.ts`, `lib/booking-email.ts`, `lib/reminders.ts`, i18n, `tests/email.test.ts`.

**Produces:** `alertsDue(r: { createdAt: Date; studioAlerted: boolean; adminAlerted: boolean }, now: Date): { studio: boolean; admin: boolean }`; `runRefundAlerts(now: Date, admin?): Promise<number>`; `BookingEmailData.paidByCard?: boolean`.

- [ ] **Step 1: Failing tests.** `alertsDue`: 47 h → neither; 48 h → studio; 7 days → studio if not yet sent, and admin; both sent → neither. `runRefundAlerts` takes `manual_required` and `failed` refunds over 0, sends one email per studio listing them all, stamps after a send that didn't fail, and leaves the row unstamped when `contact_email` is null or `PLATFORM_ALERT_EMAIL` is missing.
- [ ] **Step 2: Failing email tests.** For a card payment, the refund line reads « Votre acompte de {refund} vous est remboursé sur votre carte, en général sous 5 à 10 jours. » instead of « … par le studio ». The studio's cancellation notice reads « Acompte remboursé automatiquement par carte : {refund}. » with no « Voir les remboursements » button. Manual payments keep today's wording.
- [ ] **Step 3:** Run them (FAIL) and implement. Fill `paidByCard` in `bookingEmailContext` from the succeeded payment's provider. Fix the same wording on the booking page (`refundNote`, `refundQueued`).
- [ ] **Step 4:** Add `alerts` to `TickResult`. Before pushing, list the live refunds the first tick would alert about, and show the user.
- [ ] **Step 5:** Tests, typecheck, lint. Commit.

### Task 8: Review, ship, document

- [ ] **Step 1:** Full run: `npx vitest run`, typecheck, lint, every file in `supabase/tests/`.
- [ ] **Step 2:** One fresh Opus review of the whole branch, with this plan's Review Focus. Fix the Important findings.
- [ ] **Step 3: Ask before pushing.** Production has no Stripe key, so the deploy must change nothing for `demo-abidjan`: check its page, `/reserver` and a manual hold's account choice, and that the tick answers 200.
- [ ] **Step 4:** Ask whether to delete `sandbox-paris` and its test bookings, or keep it for week 6.
- [ ] **Step 5:** Tick the vault's `8-Week Plan.md`. Update the vault hub, `Stripe Connect.md`, `Payments.md` and Build Log, plus `CLAUDE.md` (providers line, layout, Pending). Run `/compress` last.

**Left for the first real French studio (user):** activate the live Stripe platform account and its Connect profile; put a live key on Vercel; create the live webhook endpoint at `https://studio.12isk.xyz/api/webhooks/stripe` with events from **Connected accounts** (`checkout.session.completed`, `account.updated`, `account.application.deauthorized`, `refund.updated`, `refund.failed`) and put its secret on Vercel; make one real booking and refund it.
