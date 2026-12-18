# Week 3: Manual Deposits Implementation Plan

> **For agentic workers:** REQUIRED SUB-SKILL: Use superpowers:subagent-driven-development or superpowers:executing-plans to implement this plan task-by-task. Steps use checkbox (`- [ ]`) syntax for tracking.

**Goal:** Ivorian studios take deposits without CinetPay: the guest gets a long hold plus payment instructions (Wave, Orange Money, etc.), pays the studio directly, and staff mark the deposit received in the dashboard, which confirms the booking through `apply_payment_success()`.

**Architecture:** `manual` becomes a third `payment_provider`. It is a `PaymentProvider` adapter in `lib/payments/` whose `createDeposit` returns instructions instead of a redirect URL, and whose `refund` always returns `manual_required`. The hold length comes from the provider account (`payment_accounts.hold_minutes`, 12 h by default for manual), capped at the session start. Staff confirm through a security-definer RPC that calls `apply_payment_success()`, so the state machine and `no_double_booking` stay the only guarantees. Expiry runs as a pg_cron SQL job (no app URL needed).

**Tech Stack:** Next.js 16 server actions, Supabase Postgres (RPC, pg_cron), Zod 4, Resend REST API through `fetch` (no new npm dependency), Vitest.

**Spec:** Decision of 2026-12-16 (this conversation): "manual deposit flow for now; plan week 3 around a 'manual' PaymentProvider and longer per-provider holds". Payment interface: vault note `Payments.md` and [technical plan](https://claude.ai/artifact/9y94cBLMsBWrEx9sL7ajNs) section 2. Project rules: `CLAUDE.md`.

## Global Constraints

- Only `apply_payment_success()` moves a booking out of `hold`. Staff never update `bookings.status` from/to `hold`/`expired` directly (guard trigger `bookings_staff_guard`).
- Amounts are integer minor units plus currency; XOF has no minor unit.
- Times stored as `timestamptz` UTC; display in the studio's time zone (`formatInStudioTz`, `clock`).
- Per-studio rules are settings, never hardcoded: the 12 h default is a column default, editable by the owner.
- Every DB change is a migration in `supabase/migrations/` with its RLS/grants. `alter type ... add value` must be in its own migration file (a new enum value can't be used in the same transaction).
- Validate inputs with Zod at route/action boundaries.
- UI copy in `lib/i18n/fr.ts` first, then `en.ts`; no hardcoded strings (dashboard copy may stay French-only, as today).
- Guest pages: stone canvas, `SessionTicket`, black pill submit; brand colour only as a small accent. Dashboard: lucide 16px stroke 1.5.
- No new npm dependency. Resend is called with `fetch`.
- Payment code must never call a real provider with the `DEMO-PLACEHOLDER` CinetPay row; it is deleted in Task 9.
- The folder is not a git clone yet (pending item in CLAUDE.md). Commit steps apply once it is; until then skip them and keep going.
- After each migration: apply it through the Supabase MCP (`apply_migration`) to `mvkwmutuwdlaefspuguq`, then regenerate `lib/database.types.ts` (`generate_typescript_types`).

## Review Focus

1. **Session starts before the hold would end.** A guest books at 09:00 for 11:00 with a 12 h hold: `hold_expires_at` must be 11:00 (the session start), not 21:00. Test in Task 3.
2. **Staff confirm a deposit after the hold expired.** If the slot is still free the booking is confirmed; if someone else took it, a `late_payment` refund row appears with status `manual_required` (not `pending`). Test in Task 2.
3. **Double click on "Acompte reçu".** The second call returns `duplicate` and sends no second email. Tests in Task 2 (RPC) and Task 6 (`email_log` dedupe).
4. **Studio with no usable payment account** (none, or only the CinetPay placeholder): `/reserver` returns `unavailable`, never inserts a hold. Test in Task 3.
5. **Guest already has a pending 12 h hold and tries a second booking.** `holdLimitReached` refuses (`limit`); the error copy tells them to pay or wait for the first one. Test exists for the limit; copy change in Task 5.

---

## File Structure

| File | Responsibility |
|---|---|
| `supabase/migrations/20261217090000_v3_manual_provider_enum.sql` | `payment_provider` gets `manual` |
| `supabase/migrations/20261217090100_v3_manual_deposits.sql` | account columns, RPCs, refund status for manual, `expire_holds()` + cron |
| `supabase/tests/manual_deposits.sql` | rollback-only SQL test of the RPCs (same style as `rls_guards.sql`) |
| `lib/payments/types.ts` | `ProviderId`, `PaymentAccount`, `DepositRequest`, `DepositStart`, `RefundResult`, `PaymentProvider` |
| `lib/payments/manual.ts` | Zod `ManualInstructions`, `manualProvider` |
| `lib/payments/index.ts` | `activeAccount`, `providerFor`, `holdMinutesFor`, `holdExpiry` |
| `lib/booking.ts` | `HoldContext` takes `holdExpiresAt` instead of reading `studio.hold_minutes` |
| `app/s/[host]/reserver/actions.ts` | `createHold` picks the account, inserts the payment row, sends emails, returns instructions |
| `app/s/[host]/reserver/details-form.tsx` | held screen shows instructions, amount, reference, deadline |
| `lib/email/templates.ts` | pure `renderEmail(kind, data, locale)` |
| `lib/email/send.ts` | `sendBookingEmail` (email_log dedupe + Resend fetch) |
| `app/d/[slug]/paiement/` | owner sets methods, numbers, hold length |
| `app/d/[slug]/acomptes/` | staff list of pending deposits, "Acompte reçu" / "Libérer" |
| `tests/payments.test.ts`, `tests/email.test.ts` | unit tests |

---

### Task 1: Manual provider account in the database

**Files:**
- Create: `supabase/migrations/20261217090000_v3_manual_provider_enum.sql`
- Create: `supabase/migrations/20261217090100_v3_manual_deposits.sql` (account columns and RPC only; Task 2 has its own file)
- Create: `supabase/tests/manual_deposits.sql`
- Modify: `lib/database.types.ts` (regenerated)

**Interfaces:**
- Produces: columns `payment_accounts.manual_instructions jsonb null`, `payment_accounts.hold_minutes smallint null`; RPC `set_manual_payment_account(p_studio uuid, p_instructions jsonb, p_hold_minutes int) returns void`, executable by `authenticated`.

- [ ] **Step 1: Enum migration** `…090000_v3_manual_provider_enum.sql`: `alter type public.payment_provider add value if not exists 'manual';` and nothing else.

- [ ] **Step 2: Write the SQL test first** in `supabase/tests/manual_deposits.sql` (begin … rollback, `raise notice` outcomes, like `rls_guards.sql`). Cases for this task:
  - As the owner of `demo-abidjan` (`set local role authenticated; set local request.jwt.claims …`): `set_manual_payment_account(studio, '[{"method":"wave","number":"+2250700000000"}]', 720)` → row exists with `provider='manual'`, `charges_enabled=true`, `hold_minutes=720`.
  - Calling it again with 2 methods and 480 → same row updated (upsert on `(studio_id, provider)`).
  - As a staff (non-owner) member → raises `not_allowed`.
  - `p_instructions = '[]'` → raises (check constraint). 6 entries → raises. `p_hold_minutes = 30` → raises (`hold_minutes` for manual must be 60–2880).

- [ ] **Step 3: Account migration** `…090100_v3_manual_deposits.sql`:
  - `alter table payment_accounts add column manual_instructions jsonb, add column hold_minutes smallint check (hold_minutes between 5 and 2880);`
  - constraint `manual_needs_instructions check (provider <> 'manual' or (jsonb_typeof(manual_instructions) = 'array' and jsonb_array_length(manual_instructions) between 1 and 5 and hold_minutes between 60 and 2880))`.
  - `set_manual_payment_account`: `security definer`, `search_path = ''`; raise `not_allowed` (errcode 42501) unless `public.is_owner(p_studio)`; `insert … on conflict (studio_id, provider) do update` setting `manual_instructions`, `hold_minutes`, `charges_enabled = true`, `details_submitted = true`, `last_checked_at = now()`. `revoke all … from public, anon; grant execute … to authenticated;`

- [ ] **Step 4: Apply** both migrations with `apply_migration`, run `supabase/tests/manual_deposits.sql` with `execute_sql`. Expected: every notice reports the expected outcome.

- [ ] **Step 5: Regenerate types** with `generate_typescript_types` into `lib/database.types.ts`; `npm run typecheck` passes.

- [ ] **Step 6: Commit** `feat(db): manual payment provider account`.

---

### Task 2: Confirm, release and expire in the database

**Files:**
- Create: `supabase/migrations/20261217090200_v3_manual_confirm.sql`
- Modify: `supabase/tests/manual_deposits.sql`
- Modify: `supabase/migrations/README.md` (pg_cron note)
- Modify: `lib/database.types.ts` (regenerated)

**Interfaces:**
- Consumes: Task 1 columns.
- Produces:
  - `confirm_manual_deposit(p_booking uuid, p_method text, p_reference text) returns text`: returns what `apply_payment_success` returns (`confirmed` | `pending_approval` | `refund_late_payment` | `duplicate`). Granted to `authenticated`.
  - `release_manual_hold(p_booking uuid) returns void`. Granted to `authenticated`.
  - `expire_holds() returns int`. Not granted to API roles; run by pg_cron job `expire-holds` every minute.
  - `apply_payment_success` unchanged signature; its `late_payment` refund row gets status `manual_required` when `payments.provider = 'manual'`.

- [ ] **Step 1: Extend the SQL test** (fixtures: a `hold` booking on demo-abidjan + a `pending` `manual` payment with `provider_ref = booking.reference`, inserted as the service role inside the transaction):
  - Staff member calls `confirm_manual_deposit(b, 'wave', 'TX123')` → returns `pending_approval` (demo is request mode) or `confirmed`; payment `succeeded`, `method='wave'`, `provider_payment_id='TX123'`.
  - Second call → `duplicate`.
  - Non-member → `not_allowed`.
  - `p_method = 'bitcoin'` → raises `bad_method` (allowed: `wave, orange_money, mtn_momo, moov_money, bank_transfer, cash`).
  - Expired hold, slot free → `confirm_manual_deposit` returns the target status.
  - Expired hold, another booking now holds the slot → returns `refund_late_payment`, `refunds.status = 'manual_required'`, `reason = 'late_payment'`.
  - `release_manual_hold(b)` on a `hold` → booking `expired`, payment `failed`; on a `confirmed` booking → raises `not_hold`.
  - `expire_holds()` with one hold past `hold_expires_at` and one not → returns 1; the expired one's pending payment is `expired`.

- [ ] **Step 2: Migration** `…090200_v3_manual_confirm.sql`:
  - `confirm_manual_deposit`: security definer; lock the booking `for update`; `not_allowed` unless `public.is_member(studio_id)`; `bad_method` unless `p_method` in the list above; pick the latest `payments` row for the booking with `provider = 'manual'` and status in `('pending','expired','failed','succeeded')` (succeeded included so a replay returns `duplicate` from `apply_payment_success`); `no_manual_payment` if none; `return public.apply_payment_success(v_pay.id, nullif(trim(p_reference), ''), p_method, null);`
  - `release_manual_hold`: security definer; `is_member`; booking must be `hold` else `not_hold`; set `status = 'expired'`, `hold_expires_at = now()`; pending payments of that booking → `failed`.
  - `create or replace function public.apply_payment_success` copied from `v1_functions_rls` with only the refund insert changed to set `status = case when v_pay.provider = 'manual' then 'manual_required'::public.refund_status else 'pending' end`. Keep the `revoke`.
  - `expire_holds()`: `with e as (update bookings set status = 'expired' where status = 'hold' and hold_expires_at < now() returning id) update payments set status = 'expired' where status = 'pending' and booking_id in (select id from e)`; return the number of bookings. Revoke from `public, anon, authenticated`.
  - `select cron.schedule('expire-holds', '* * * * *', 'select public.expire_holds()');` (pure SQL, no app URL).

- [ ] **Step 3: Apply and run the test.** Expected: every notice matches.

- [ ] **Step 4: README**: note that `expire-holds` is scheduled in the DB; the `app-tick` HTTP job is still pending an app URL (reminders, week 4).

- [ ] **Step 5: Regenerate types**, `npm run typecheck`.

- [ ] **Step 6: Commit** `feat(db): confirm and release manual deposits, expire holds by cron`.

---

### Task 3: `lib/payments` provider layer

**Files:**
- Create: `lib/payments/types.ts`, `lib/payments/manual.ts`, `lib/payments/index.ts`
- Test: `tests/payments.test.ts`

**Interfaces:**
- Produces:
```ts
// types.ts
export type ProviderId = "stripe" | "cinetpay" | "manual";
export type PaymentAccount = {
  id: string; studio_id: string; provider: ProviderId; charges_enabled: boolean;
  hold_minutes: number | null; manual_instructions: Json | null; cinetpay_site_id: string | null;
};
export type DepositRequest = { bookingId: string; reference: string; amountMinor: number; currency: Currency;
  guest: { name: string; phone: string; email: string } };
export type DepositStart =
  | { kind: "redirect"; redirectUrl: string; providerRef: string }
  | { kind: "instructions"; instructions: ManualInstruction[]; providerRef: string };
export type RefundResult = { status: "succeeded" | "processing"; providerRefundId: string } | { status: "manual_required" };
export interface PaymentProvider {
  id: ProviderId;
  createDeposit(account: PaymentAccount, req: DepositRequest): Promise<DepositStart>;
  refund(account: PaymentAccount, payment: { id: string; provider_ref: string; amount_minor: number }, amountMinor: number, refundId: string): Promise<RefundResult>;
}
// Webhook methods (parseWebhook, fetchStatus, cancelPending, startConnect, refreshAccount) join the interface with the first online adapter.

// manual.ts
export const MANUAL_METHODS = ["wave", "orange_money", "mtn_momo", "moov_money", "bank_transfer", "cash"] as const;
export const ManualInstruction: z.ZodObject<{ method: z.enum(MANUAL_METHODS); number: string 3–40 trimmed; holder?: string ≤80 trimmed }>;
export const ManualInstructions = z.array(ManualInstruction).min(1).max(5);
export type ManualInstruction = z.infer<typeof ManualInstruction>;
export const manualProvider: PaymentProvider;

// index.ts
export const DEFAULT_MANUAL_HOLD_MINUTES = 720;
export function activeAccount(accounts: PaymentAccount[]): PaymentAccount | null;
export function providerFor(id: ProviderId): PaymentProvider;           // throws Error("provider_not_implemented") for stripe/cinetpay this week
export function holdMinutesFor(account: PaymentAccount, studioHoldMinutes: number): number;
export function holdExpiry(now: Date, sessionStart: Date, minutes: number): Date;
```

- [ ] **Step 1: Write failing tests** in `tests/payments.test.ts`:
  - `activeAccount`: returns the `manual` row when it is the only `charges_enabled` one; returns `null` for `[]`; returns `null` for only `{provider:"cinetpay", charges_enabled:true, cinetpay_site_id:"DEMO-PLACEHOLDER"}`; skips `charges_enabled:false`; with both `cinetpay` (real) and `manual` enabled returns `manual` (only implemented providers are picked; order `stripe, cinetpay, manual` among implemented ones).
  - `holdMinutesFor`: manual with `hold_minutes:null` → 720; manual with 480 → 480; a non-manual account with `null` → the studio's value (10).
  - `holdExpiry(new Date("2027-01-16T09:00:00Z"), new Date("2027-01-16T11:00:00Z"), 720)` → `2027-01-16T11:00:00.000Z`; with 60 → `10:00`.
  - `manualProvider.createDeposit` with valid instructions → `{ kind:"instructions", providerRef: req.reference, instructions: [...] }`; with `manual_instructions: []` → rejects.
  - `manualProvider.refund(...)` → `{ status: "manual_required" }`.
  - `providerFor("cinetpay")` throws `provider_not_implemented`.

- [ ] **Step 2: Run** `npx vitest run tests/payments.test.ts`. Expected: FAIL, modules missing.

- [ ] **Step 3: Implement** the three files to the interfaces above. `activeAccount` also ignores any account whose `cinetpay_site_id === "DEMO-PLACEHOLDER"`. `holdExpiry` = earlier of `now + minutes` and `sessionStart`.

- [ ] **Step 4: Run** `npm test`. Expected: all pass (86 existing + new).

- [ ] **Step 5: Commit** `feat(payments): PaymentProvider interface and manual adapter`.

---

### Task 4: `createHold` uses the account, records the payment

**Files:**
- Modify: `lib/booking.ts`, `tests/booking.test.ts`
- Modify: `app/s/[host]/reserver/actions.ts`
- Modify: `app/s/[host]/reserver/page.tsx` (pass hold minutes from the account)

**Interfaces:**
- Consumes: Task 3 `activeAccount`, `providerFor`, `holdMinutesFor`, `holdExpiry`.
- Produces:
  - `HoldContext` loses `studio.hold_minutes` and gains `holdMinutes: number`; `planHold` sets `row.hold_expires_at = holdExpiry(ctx.now, slot.start, ctx.holdMinutes).toISOString()`.
  - `HoldState` "held" variant gains `expiresAt: string` and `deposit: DepositStart`.
  - `loadPaymentAccounts(studioId: string): Promise<PaymentAccount[]>` in `lib/public-booking.ts` (admin client, `select id, studio_id, provider, charges_enabled, hold_minutes, manual_instructions, cinetpay_site_id`).

- [ ] **Step 1: Update tests** in `tests/booking.test.ts`: the `ctx` fixture gets `holdMinutes: 10` (drop `studio.hold_minutes`); new test "caps the hold at the session start" with `holdMinutes: 720`, `now 2027-01-16T08:00Z`, slot `10:00Z` → `row.hold_expires_at === "2027-01-16T10:00:00.000Z"`.

- [ ] **Step 2: Run** `npx vitest run tests/booking.test.ts`. Expected: FAIL on the new test (and type error on the fixture).

- [ ] **Step 3: Implement** in `lib/booking.ts`.

- [ ] **Step 4: `createHold`** order: parse → catalog → `loadPaymentAccounts` → `activeAccount` (none → `unavailable`, before anything is inserted) → `planHold` with `holdMinutes: holdMinutesFor(account, cat.studio.hold_minutes)` → limit check → insert booking → `providerFor(account.provider).createDeposit(account, …)` → insert `payments` row (`provider = account.provider`, `status 'pending'`, `amount_minor = deposit_minor`, `currency`, `provider_ref = deposit.providerRef`). If the payment insert fails, update the booking to `expired` with the admin client and return `unavailable`. Emails are added in Task 6. Return `held` with `expiresAt` and `deposit`.
  - A deposit of 0 (deposit_percent can't be 0; skip) — no special case.

- [ ] **Step 5: `page.tsx`**: the `holdMinutes` prop becomes the account's `holdMinutesFor` value, so the pre-submit copy says "12 h" for manual studios.

- [ ] **Step 6: Run** `npm test && npm run typecheck`. Expected: pass.

- [ ] **Step 7: Commit** `feat(booking): holds follow the payment account and create a pending payment`.

---

### Task 5: Guest held screen with payment instructions

**Files:**
- Modify: `app/s/[host]/reserver/details-form.tsx`
- Modify: `lib/i18n/fr.ts`, `lib/i18n/en.ts`
- Create: `lib/payments/labels.ts` (method → label key), test in `tests/payments.test.ts`

**Interfaces:**
- Consumes: Task 4 `HoldState` "held" (`expiresAt`, `deposit`).
- Produces: dictionary keys `booking.methods.{wave,orange_money,mtn_momo,moov_money,bank_transfer,cash}`, `booking.manualTitle`, `booking.manualBody` (`{amount}`, `{reference}`, `{deadline}`), `booking.manualSteps` (array of 3 strings), `booking.heldUntil` (`{time}`); `holdLabel(minutes, t)` in `lib/format.ts` → "10 min" / "12 h" / "1 h 30".

- [ ] **Step 1: Test** `holdLabel(10)` → `"10 min"`, `holdLabel(720)` → `"12 h"`, `holdLabel(90)` → `"1 h 30"`.

- [ ] **Step 2: Run, see it fail; implement `holdLabel`; run, see it pass.**

- [ ] **Step 3: Copy (fr):**
  - `manualTitle`: "Payez l'acompte pour confirmer"
  - `manualBody`: "Envoyez {amount} à l'un des numéros ci-dessous avant {deadline}, avec la référence {reference} en motif. Le studio confirme votre session dès réception."
  - `manualSteps`: ["Envoyez l'acompte", "Indiquez la référence en motif", "Le studio confirme par email"]
  - `heldUntil`: "Bloqué jusqu'à {time}"
  - `errors.limit` becomes: "Vous avez déjà une réservation en attente d'acompte. Payez-la ou attendez qu'elle expire."
  - Methods: Wave, Orange Money, MTN MoMo, Moov Money, Virement, Espèces au studio.
  - en: same keys, plain English.

- [ ] **Step 4: Held screen**: when `state.deposit.kind === "instructions"`, the ticket label is `RecDot` + `heldUntil` (deadline = `clock(new Date(state.expiresAt), studio tz)`, plus day label when not today); amount row is the deposit; below, a list of methods (label, number in `.timecode`, holder) with a copy-number button (client, `navigator.clipboard`), the reference in `.timecode`, and `manualSteps`. Keep the existing redirect branch for `kind: "redirect"` (unused this week, so: `window.location.assign(redirectUrl)` on mount). Use `.rise-in` with `--i` stagger.

- [ ] **Step 5: Check in the browser**: `npm run dev`, book on `demo-abidjan` (after Task 9 gives it a manual account, or temporarily via Task 8's page). Mobile preset 375 wide. Expected: instructions visible without horizontal scroll, fields 16px, deadline in Africa/Abidjan time.

- [ ] **Step 6: Commit** `feat(reserver): manual deposit instructions after the hold`.

---

### Task 6: Emails (Resend)

**Files:**
- Create: `lib/email/templates.ts`, `lib/email/send.ts`
- Test: `tests/email.test.ts`
- Modify: `app/s/[host]/reserver/actions.ts` (send after hold), `lib/i18n/fr.ts`, `lib/i18n/en.ts` (`email` section)
- Modify: `.env.example` if present, else note in CLAUDE.md: `RESEND_API_KEY`, `EMAIL_FROM` (e.g. `reservations@<domain>`)

**Interfaces:**
- Produces:
```ts
export type EmailKind = "deposit_instructions" | "deposit_pending" | "booking_confirmed" | "request_received";
export type BookingEmailData = { studioName: string; reference: string; room: string; whenLabel: string;
  depositMinor: number; totalMinor: number; currency: Currency; instructions?: ManualInstruction[];
  deadlineLabel?: string; dashboardUrl?: string; guestName: string; guestPhone: string };
export function renderEmail(kind: EmailKind, data: BookingEmailData, locale: Locale): { subject: string; html: string; text: string };
export async function sendBookingEmail(args: { studioId: string; bookingId: string; kind: EmailKind; to: string;
  replyTo?: string | null; fromName: string; content: { subject: string; html: string; text: string } }):
  Promise<"sent" | "duplicate" | "skipped" | "failed">;
```
- Recipients: `deposit_instructions` → guest; `deposit_pending` → `studios.contact_email` (skip if null), with a link `appUrl()/d/<slug>/acomptes`; `booking_confirmed` / `request_received` → guest, sent by Task 7's action.

- [ ] **Step 1: Tests** for `renderEmail`:
  - `deposit_instructions` (fr, XOF 13 500): subject contains the studio name and reference; text contains `formatMoney(13500,"XOF","fr")`, each instruction number, and the deadline label.
  - All user-supplied strings are HTML-escaped: `guestName = "<b>x</b>"` → html contains `&lt;b&gt;`.
  - `request_received` text says the studio will confirm; `booking_confirmed` does not.
  - en locale returns English subject.

- [ ] **Step 2: Run, fail; implement `renderEmail`** (plain inline-styled HTML, one column, no images; text version for every kind).

- [ ] **Step 3: Implement `sendBookingEmail`**: if `RESEND_API_KEY` is unset → `console.info` and return `skipped` (no log row). Else insert `email_log (studio_id, booking_id, kind, to_email)` with the admin client; unique violation (`23505`, index `email_once`) → `duplicate`. `POST https://api.resend.com/emails` with `Authorization: Bearer`, header `Idempotency-Key: <bookingId>:<kind>`, body `{ from: "<fromName> <EMAIL_FROM>", to, reply_to, subject, html, text }`. On success update `resend_id`; on failure delete the log row (so a retry can send) and return `failed`. Never throw into the caller.

- [ ] **Step 4: Wire into `createHold`** after the payment row: send `deposit_instructions` and `deposit_pending` with `Promise.allSettled`; a failed email never fails the hold.

- [ ] **Step 5: Run** `npm test && npm run typecheck`; with a real key in `.env.local`, make one booking and check both emails arrive (the user's own address as guest).

- [ ] **Step 6: Commit** `feat(email): deposit instructions and studio notice via Resend`.

---

### Task 7: Dashboard "Acomptes" queue

**Files:**
- Create: `app/d/[slug]/acomptes/page.tsx`, `app/d/[slug]/acomptes/actions.ts`
- Create: `lib/deposits.ts` (query + pure row mapping), test in `tests/payments.test.ts`
- Modify: `app/d/[slug]/layout.tsx` (nav link with count), `lib/i18n/fr.ts`

**Interfaces:**
- Consumes: RPCs from Task 2, `sendBookingEmail`/`renderEmail` from Task 6.
- Produces: `loadPendingDeposits(slug): Promise<PendingDeposit[]>` (session client; bookings with `status in ('hold','expired')` and a `manual` payment in `pending|expired`, expired ones only from the last 72 h, ordered by `lower(during)`); `type PendingDeposit = { bookingId; reference; guestName; guestPhone; room; start: Date; depositMinor; currency; holdExpiresAt: Date | null; expired: boolean }`; server actions `confirmDeposit(formData)` and `releaseHold(formData)`.

- [ ] **Step 1: Test** the pure mapper `toPendingDeposit(row, now)`: `expired` true when status is `expired` or `hold_expires_at < now`.

- [ ] **Step 2: Run, fail; implement; pass.**

- [ ] **Step 3: Page**: one row per deposit: guest name + phone (tel: link), reference and amount in `.timecode`, session date/time in the studio tz, "expire à 21:00" or "expirée" badge. Form: method `<select>` (the studio's own methods first), optional "Réf. transaction" input, submit "Acompte reçu"; secondary button "Libérer le créneau" with a native confirm step (two-click: first click reveals "Confirmer"). Empty state: "Aucun acompte en attente".

- [ ] **Step 4: Actions** (Zod: `bookingId` uuid, `method` in `MANUAL_METHODS`, `reference` ≤ 80):
  - `confirmDeposit` → `supabase.rpc("confirm_manual_deposit", …)` with the session client. Result `confirmed` → send `booking_confirmed`; `pending_approval` → `request_received`; `refund_late_payment` → show "Créneau déjà pris : remboursement à faire" (the refund task appears; refund UI is week 4); `duplicate` → no email. Then `revalidatePath` for the page and the calendar.
  - `releaseHold` → `rpc("release_manual_hold")`, revalidate.
  - RPC errors `not_allowed` / `not_hold` → inline French message, no throw.

- [ ] **Step 5: Nav**: "Acomptes" link (lucide `Banknote`) after Calendrier, with the count of non-expired pending deposits in `.timecode` when > 0.

- [ ] **Step 6: Browser check** signed in on `/d/demo-abidjan/acomptes`: confirm one hold → disappears from the list, shows as "À valider" on the calendar, guest email logged in `email_log`.

- [ ] **Step 7: Commit** `feat(dashboard): pending deposits queue with confirm and release`.

---

### Task 8: Owner payment settings page

**Files:**
- Create: `app/d/[slug]/paiement/page.tsx`, `app/d/[slug]/paiement/actions.ts`, `app/d/[slug]/paiement/form.tsx` (client: add/remove rows)
- Modify: `app/d/[slug]/layout.tsx` (owner-only link), `lib/i18n/fr.ts`

**Interfaces:**
- Consumes: `ManualInstructions` (Task 3), `set_manual_payment_account` (Task 1), `revalidateStudioHosts`.
- Produces: server action `saveManualPayment(formData)`.

- [ ] **Step 1: Page** (owner only, like `/tarifs`): up to 5 rows (method select, number, holder name), hold length select: 2 h, 6 h, 12 h (default), 24 h, 48 h. Short explainer: guests pay you directly; you confirm in "Acomptes".

- [ ] **Step 2: Action**: Zod-parse rows into `ManualInstructions` and `holdMinutes` in `[120, 360, 720, 1440, 2880]`; call the RPC with the session client; `revalidateStudioHosts` (the `/reserver` copy shows the hold length); errors shown inline.

- [ ] **Step 3: Browser check**: save 2 methods + 6 h on demo-abidjan; `/reserver` pre-submit copy says 6 h.

- [ ] **Step 4: Commit** `feat(dashboard): manual payment settings`.

---

### Task 9: Swap the demo placeholder, update docs

**Files:**
- Modify: `CLAUDE.md`, vault `Projects/studio-booking.md`, `studio-booking/Payments.md`, `studio-booking/8-Week Plan.md`, `supabase/migrations/README.md`

- [ ] **Step 1: Data** (one `execute_sql`, in one transaction, not a migration since it is demo data): insert the `manual` account for `demo-abidjan` with the partner's real methods (ask the user for the numbers; until then a Wave placeholder number clearly marked), then `delete from payment_accounts where cinetpay_site_id = 'DEMO-PLACEHOLDER'`. Check `studios.status` stays `live`.

- [ ] **Step 2: End-to-end check**: book on demo-abidjan → instructions + 2 emails → confirm in `/acomptes` → booking `pending_approval`, guest email; book again and wait/force `hold_expires_at` into the past → within a minute `expire_holds` marks it `expired`.

- [ ] **Step 3: Docs**: CLAUDE.md "Money" + "Booking flow" (manual provider, `hold_minutes` per account, `expire-holds` cron, new routes `/acomptes`, `/paiement`, env vars), remove the week-3 blocker and placeholder items from Pending; vault hub + `Payments.md` (+ new section "Manual provider"); tick week 3 items in `8-Week Plan.md` ("Decide…" ticked now; CinetPay adapter stays open, moved to when a partner has a registered company).

- [ ] **Step 4: Commit** `docs: week 3 manual deposits`.
