# Week 4A: Requests, Studio Cancellations and Refund Queue Implementation Plan

> **For agentic workers:** REQUIRED SUB-SKILL: Use superpowers:subagent-driven-development or superpowers:executing-plans to implement this plan task-by-task. Steps use checkbox (`- [ ]`) syntax for tracking.

**Goal:** Staff approve or decline booking requests and cancel confirmed bookings from the dashboard; requests that nobody answers expire on their own; every paid deposit that must go back becomes a refund task that staff mark done on a new `/d/[slug]/remboursements` page.

**Architecture:** All status changes that can owe money go through security-definer SQL functions (`approve_request`, `decline_request`, `cancel_booking_by_studio`, `expire_requests`). They change the booking and insert the refund row in one transaction, through one internal helper `queue_full_refund()`. The staff guard trigger stops dashboard users from setting `declined` / `cancelled_*` directly, so no path skips the refund. The app only calls the RPCs, sends the guest email afterwards (a failed email never fails the action), and lists open refunds.

**Tech Stack:** Supabase Postgres (plpgsql RPCs, pg_cron), Next.js 16 server actions, Zod 4, Resend via `fetch` (existing `sendBookingEmail`), Vitest.

**Spec:** Decisions of 2026-12-17 (this conversation): week 4 split into Plans A (this), B (lookup + guest cancel), C (.ics + reminders); "100% refund on studio cancellation"; "a separate /remboursements page". Week 4 items in vault `8-Week Plan.md`. Project rules: `CLAUDE.md` (Architecture rules, Manual deposits, Database guards).

## Global Constraints

- Only `apply_payment_success()` moves a booking out of `hold`. Staff never set `hold`/`expired` (existing guard).
- After this plan, staff (`current_user = 'authenticated'`) never set `declined`, `cancelled_by_studio` or `cancelled_by_client` with a direct UPDATE; only the new security-definer functions do.
- Refund amounts are the succeeded payment's `amount_minor` (integer minor units; XOF has none). Decline, request expiry and studio cancellation refund 100%. The tiered `refund_rule` is Plan B (guest cancel), not here.
- Refund status: `manual_required` when the payment provider is `manual`, `pending` otherwise (same rule as `apply_payment_success`). Idempotent on `refunds unique (payment_id, reason)`.
- A booking with no succeeded payment (staff-made booking, or no deposit) is declined/cancelled with no refund row.
- Times stored UTC; shown in the studio time zone with `clock` / `dayLabel` from `lib/format.ts`.
- Every DB change is a migration in `supabase/migrations/` with its grants (`revoke ... from public, anon`; `grant execute ... to authenticated` only for RPCs staff call). Apply with the Supabase MCP `apply_migration` to `mvkwmutuwdlaefspuguq`, then patch `lib/database.types.ts` by hand (`Functions` section; the file is hand-compacted).
- Zod at every server action boundary. Reasons: trimmed, max 300 chars, optional. Refund reference: trimmed, max 80, optional.
- Copy in `lib/i18n/fr.ts` first, then `en.ts`. Dashboard pages may stay French-only like today (`fr.*`), emails use the studio locale.
- Dashboard UI: lucide 16px stroke 1.5, radius 8/12, `timecode` for references, times and amounts, `?result=` redirect pattern from `/acomptes`.
- No new npm dependency.
- The folder is not a git clone yet: skip commit steps until it is.

## Review Focus

1. **A request whose session starts before it expires.** `request_expires_at` is `confirmed + request_expiry_hours` and can be after the session start. `expire_requests()` must also decline requests whose session has started (`lower(during) <= now()`), and `approve_request` must refuse a started session (`started`). Tests in Task 1.
2. **Two staff members act on the same request** (one approves, one declines, or a double click). The second call fails with `not_pending` and creates no second refund; the action shows a message, not a crash. Test in Task 1 (`again:not_pending`), message mapping in Task 4.
3. **Cancelling a staff-made booking with no deposit.** It is cancelled with no refund row and the outcome is `none`; no email mentions a refund. Tests in Task 1 (`cancel_manual:none`) and Task 3 (email without `refundMinor`).
4. **A dashboard user bypasses the RPCs** with a direct `update bookings set status = 'declined'` (RLS allows member updates). The guard raises `status_via_rpc_only`. Test in Task 1.
5. **Marking a refund done twice, or a refund of another studio.** `mark_refund_done` raises `not_allowed` for both; the page shows the "already handled" message. Test in Task 1 (`refund_done_again:not_allowed`), mapping in Task 5.

---

## File Structure

| File | Responsibility |
|------|----------------|
| `supabase/migrations/20261217100000_v4_requests_cancellations.sql` | Guard update, `queue_full_refund`, `approve_request`, `decline_request`, `cancel_booking_by_studio`, `expire_requests` + cron |
| `supabase/tests/requests_cancellations.sql` | Rollback SQL test printing outcomes |
| `lib/booking-status.ts` | Pure: which staff actions a booking allows (`staffActions`) |
| `lib/refunds.ts` | Pure: `RefundTask` type and row mapper |
| `lib/refund-queue.ts` | Server loader + count for the queue and nav badge |
| `lib/booking-email.ts` | Server: build `BookingEmailData` for one booking (shared by `/acomptes` and the new actions) |
| `lib/email/templates.ts` | Two new kinds: `request_declined`, `booking_cancelled` |
| `app/d/[slug]/r/[ref]/page.tsx`, `actions.ts` | Booking detail with approve / decline / cancel |
| `app/d/[slug]/page.tsx`, `components/timeline.tsx` | Links to the detail page; "Demandes à valider" strip |
| `app/d/[slug]/remboursements/page.tsx`, `actions.ts` | Refund queue + "Remboursement effectué" |
| `app/d/[slug]/layout.tsx` | Nav entry + badges |
| `lib/i18n/fr.ts`, `en.ts` | Copy |

---

### Task 1: Requests, cancellations and refunds in the database

**Files:**
- Create: `supabase/migrations/20261217100000_v4_requests_cancellations.sql`
- Create: `supabase/tests/requests_cancellations.sql`
- Modify: `lib/database.types.ts` (Functions)

**Interfaces:**
- Produces (all `security definer`, `set search_path = ''`, raise with the given errcode):
  - `approve_request(p_booking uuid) returns text` → `'confirmed'`. Errors: `not_allowed` (42501, not a member or no row), `not_pending` (22023, status ≠ `pending_approval`), `started` (22023, `lower(during) <= now()`). Sets `confirmed_at = now()`, `request_expires_at = null`.
  - `decline_request(p_booking uuid, p_reason text) returns text` → refund outcome. Errors: `not_allowed`, `not_pending`. Sets `status = 'declined'`, `cancelled_at = now()`, `cancel_reason = nullif(trim(p_reason), '')`. Refund reason `declined`.
  - `cancel_booking_by_studio(p_booking uuid, p_reason text) returns text` → refund outcome. Errors: `not_allowed`, `not_confirmed` (22023, status ≠ `confirmed`), `started`. Sets `status = 'cancelled_by_studio'`, `cancelled_at`, `cancel_reason`. Refund reason `studio_cancel`.
  - `queue_full_refund(p_booking uuid, p_reason text) returns text` (internal, revoked from `authenticated`): latest `succeeded` payment of the booking → insert refund of its `amount_minor` with status `manual_required` (provider `manual`) or `pending`, `on conflict (payment_id, reason) do nothing`. Returns `'manual_required' | 'pending' | 'none'` (none = no succeeded payment).
  - `expire_requests() returns int` (revoked from `authenticated`): every `pending_approval` with `request_expires_at < now()` or `lower(during) <= now()` → `declined`, `cancel_reason = 'request_expired'`, `cancelled_at = now()`, refund reason `request_expired`. Returns the count. Scheduled with `cron.schedule('expire-requests', '*/5 * * * *', 'select public.expire_requests()')`.
  - `bookings_staff_guard()` replaced: same checks as today, plus for UPDATE by `authenticated`: `new.status in ('declined','cancelled_by_studio','cancelled_by_client') and new.status is distinct from old.status` → `raise exception 'status_via_rpc_only'`.
  - Existing `mark_refund_done(p_refund uuid, p_reference text)` is unchanged.

- [ ] **Step 1: Write the SQL test** `supabase/tests/requests_cancellations.sql` in the style of `supabase/tests/manual_deposits.sql` (helpers in `pg_temp`, one `do` block, sets `request.jwt.claims` + `role authenticated` to act as a member, always ends with `raise exception 'RESULT %'`). Studio: `demo-abidjan` row, booking mode forced to `request` inside the block. Helper `pg_temp.mk_paid(s, r, start, provider)` inserts a `hold` + `payments` row and calls `apply_payment_success` so the booking ends in `pending_approval` with a succeeded payment. Header lists the expected line:

```
-- Expected:
--   approve:confirmed again:not_pending
--   decline:manual_required refund:declined/manual_required/6000 decline_again:not_pending
--   outsider:not_allowed
--   cancel:manual_required cancel_refund:studio_cancel/6000 cancel_pending:not_confirmed
--   cancel_manual:none cancel_started:started approve_started:started
--   direct_decline:status_via_rpc_only direct_cancel:status_via_rpc_only
--   expire:2 expired_late:declined/request_expired expired_started:declined still_pending:pending_approval
--   stripe_refund:pending refund_done:manual_done refund_done_again:not_allowed
```

Cases behind the labels: `cancel_manual` = staff-inserted `confirmed` booking with no payment; `cancel_started` / `approve_started` = session started 1 h ago; `expire` = one request with `request_expires_at` in the past, one with the session started, one still in the future (stays `pending_approval`); `stripe_refund` = a payment row with provider `stripe` declined → refund status `pending`; `refund_done_again` = `mark_refund_done` on the already-done refund.

- [ ] **Step 2: Run it before the migration.** Run the file with the Supabase MCP `execute_sql`. Expected: error `function public.approve_request(uuid) does not exist`.

- [ ] **Step 3: Write the migration** with the Interfaces above. Grants: `approve_request`, `decline_request`, `cancel_booking_by_studio` → `authenticated`; `queue_full_refund`, `expire_requests` → revoked from `public, anon, authenticated`. Each RPC locks the booking `for update` before checking status.

- [ ] **Step 4: Apply and re-run.** `apply_migration` (name `v4_requests_cancellations`), then `execute_sql` on the test. Expected: `RESULT` line equals the header line exactly. Also run `supabase/tests/rls_guards.sql` and `manual_deposits.sql`: outcomes unchanged.

- [ ] **Step 5: Patch `lib/database.types.ts`** `Functions` with the three RPCs (`Args`, `Returns: string`). Run `npm run typecheck`. Expected: clean.

- [ ] **Step 6: Commit** `feat(db): approve, decline, cancel and expire requests with refund rows`.

---

### Task 2: Pure status and refund helpers

**Files:**
- Create: `lib/booking-status.ts`, `lib/refunds.ts`
- Test: `tests/booking-status.test.ts`, `tests/refunds.test.ts`

**Interfaces:**
- Produces:
  - `type StaffActions = { approve: boolean; decline: boolean; cancel: boolean }`
  - `staffActions(status: string, start: Date, now: Date): StaffActions`: `pending_approval` → approve only if `now < start`, decline always; `confirmed` → cancel only if `now < start`; any other status → all false.
  - `type RefundReason = "client_cancel" | "studio_cancel" | "declined" | "request_expired" | "late_payment" | "manual"`
  - `type RefundTask = { refundId: string; bookingId: string; reference: string; guestName: string; guestPhone: string; amountMinor: number; currency: Currency; reason: RefundReason; method: string | null; payerPhone: string | null; createdAt: Date; ageHours: number }`
  - `toRefundTask(row: RefundRow, now: Date): RefundTask` where `RefundRow = { id; booking_id; amount_minor; reason; created_at; reference; guest_name; guest_phone; currency; method: string | null; payer_phone: string | null }`. `ageHours` = whole hours since `created_at`, floored.

- [ ] **Step 1: Write failing tests.**
  - `staffActions("pending_approval", in2h, now)` → `{ approve: true, decline: true, cancel: false }`
  - `staffActions("pending_approval", past1h, now)` → `{ approve: false, decline: true, cancel: false }`
  - `staffActions("confirmed", in2h, now)` → `{ approve: false, decline: false, cancel: true }`
  - `staffActions("confirmed", past1h, now)` → all false
  - `staffActions("cancelled_by_studio", in2h, now)` and `"hold"` → all false
  - `toRefundTask` with `created_at` 50 h 30 min before `now` → `ageHours: 50`, `amountMinor` copied, `currency: "XOF"`, `createdAt` a `Date`.

- [ ] **Step 2: Run** `npx vitest run tests/booking-status.test.ts tests/refunds.test.ts`. Expected: FAIL, modules not found.

- [ ] **Step 3: Implement** both files (pure, no server imports, so tests don't need env).

- [ ] **Step 4: Run** the same command. Expected: PASS.

- [ ] **Step 5: Commit** `feat: staff action rules and refund task mapper`.

---

### Task 3: Decline and cancellation emails, shared email context

**Files:**
- Modify: `lib/email/templates.ts`, `lib/i18n/fr.ts`, `lib/i18n/en.ts`
- Create: `lib/booking-email.ts`
- Modify: `app/d/[slug]/acomptes/actions.ts` (use the shared builder)
- Test: `tests/email.test.ts`

**Interfaces:**
- Produces:
  - `EmailKind` gains `"request_declined" | "booking_cancelled"`.
  - `BookingEmailData` gains `refundMinor?: number` and `reason?: string`.
  - `type SessionClient = Awaited<ReturnType<typeof createSessionClient>>` (exported from `lib/booking-email.ts`; no such type exists yet).
  - `bookingEmailContext(supabase: SessionClient, studio: { id: string; name: string; timezone: string }, bookingId: string): Promise<{ to: string | null; locale: Locale; replyTo: string | null; fromName: string; data: BookingEmailData } | null>` in `lib/booking-email.ts` (`import "server-only"`). It is the query + `whenLabel` code now inline in `confirmDeposit`, moved out; `confirmDeposit` calls it.
- Copy (fr; en equivalent):
  - `declinedSubject: "{studio} : demande non retenue"`, `declinedIntro: "Le studio ne peut pas accepter votre demande pour ce créneau."`
  - `cancelledSubject: "{studio} : séance annulée"`, `cancelledIntro: "Le studio a annulé votre séance."`
  - `reasonLabel: "Motif"`, `refundLine: "Votre acompte de {refund} vous sera remboursé par le studio."`
  - The refund line appears only when `refundMinor > 0`; the reason row only when `reason` is set. Both kinds omit the deposit/balance outro.

- [ ] **Step 1: Write failing tests** in `tests/email.test.ts`:
  - `renderEmail("request_declined", { ...base, refundMinor: 6000, reason: "Studio fermé" }, "fr")`: subject contains `demande non retenue`; text contains `6 000` and `Studio fermé`.
  - `renderEmail("booking_cancelled", { ...base }, "fr")` (no refund): text does not contain `remboursé`.
  - `reason: "<b>x</b>"` is escaped in `html` (`&lt;b&gt;`).
  - English subject for `booking_cancelled` contains `cancelled`.

- [ ] **Step 2: Run** `npx vitest run tests/email.test.ts`. Expected: FAIL on the new cases.

- [ ] **Step 3: Implement** the two kinds and copy; move the email context code to `lib/booking-email.ts`; switch `confirmDeposit` to it.

- [ ] **Step 4: Run** `npx vitest run` and `npm run typecheck`. Expected: all pass (123 + new), clean.

- [ ] **Step 5: Commit** `feat(email): request declined and booking cancelled emails`.

---

### Task 4: Booking detail page with approve, decline, cancel

**Files:**
- Create: `app/d/[slug]/r/[ref]/page.tsx`, `app/d/[slug]/r/[ref]/actions.ts`
- Modify: `components/timeline.tsx` (optional `href` on `TimelineItem`, rendered as a `Link` block), `app/d/[slug]/page.tsx` (items and session rows link to `/d/${slug}/r/${reference}`; "Demandes à valider" strip), `lib/calendar.ts` if the strip needs its own query, `lib/i18n/fr.ts`, `en.ts`

**Interfaces:**
- Consumes: Task 1 RPCs, `staffActions` (Task 2), `bookingEmailContext` + new kinds (Task 3), `sendBookingEmail`.
- Produces: server actions `approveRequest(slug, form)`, `declineRequest(slug, form)`, `cancelBooking(slug, form)` (form: `bookingId` uuid, `reason` optional). Each redirects to `/d/${slug}/r/${ref}?result=<outcome>` where outcome is `confirmed`, `declined`, `cancelled`, or an error key `not_allowed | not_pending | not_confirmed | started | invalid | failed` (map from the RPC error message like `rpcError` in `/acomptes`).
  - `loadPendingRequests(studioId): Promise<{ reference; guestName; start; end; roomId; requestExpiresAt: Date }[]>`: future `pending_approval` bookings, sorted by `request_expires_at`. `countPendingRequests(studioId): Promise<number>` wraps it in try/catch → 0 (badge rule from week 3).

Page content: guest name, phone, email; room, service, day and time (studio TZ); status label; total, deposit, payment status/method/reference if any; refund rows for this booking with status; then the actions `staffActions` allows. Decline and cancel each sit in a `<details>` with a reason textarea and a confirm button (two-step, as "Libérer le créneau"). The cancel confirm text states the refund: "L'acompte de {amount} sera à rembourser" when a succeeded payment exists. Unknown reference or another studio's → `notFound()`.

After a successful RPC: approve sends `booking_confirmed`; decline sends `request_declined`; cancel sends `booking_cancelled`; `refundMinor` = the refund row amount just created (read by booking id + reason), `reason` = the staff reason. Email inside try/catch (week 3 rule). Then `revalidatePath(\`/d/${slug}\`, "layout")`. No `revalidateStudioHosts`: public pages read `busy_ranges` live, so a freed slot shows at once.

- [ ] **Step 1: Write a failing test** for the error mapping: export `staffRpcError(message?: string): string` from `lib/booking-status.ts`; tests: `"... not_pending ..."` → `"not_pending"`, `"started"` → `"started"`, `"not_confirmed"` → `"not_confirmed"`, `"not_allowed"` → `"not_allowed"`, `undefined` → `"failed"`.

- [ ] **Step 2: Run** `npx vitest run tests/booking-status.test.ts`. Expected: FAIL on `staffRpcError`.

- [ ] **Step 3: Implement** `staffRpcError`, the actions, the page, the timeline links, the requests strip (above the timeline, only when non-empty: time, guest, room, "expire dans {n} h", link) and the nav badge on "Calendrier" (count of pending requests).

- [ ] **Step 4: Verify.** `npx vitest run`, `npm run typecheck`, `npm run lint`: clean. In the preview (signed in as owner of `demo-abidjan`; switch the studio to `request` mode for the check with `execute_sql`, switch back after): make a booking on `/reserver`, confirm its deposit on `/acomptes`, see it in the strip, open it, decline with a reason → status `declined`, a refund row `manual_required`, `?result=declined`. Second booking: approve → `confirmed`, then cancel → `cancelled_by_studio`. Server log shows the email lines (skipped without `RESEND_API_KEY`).

- [ ] **Step 5: Commit** `feat(dashboard): booking page with approve, decline and cancel`.

---

### Task 5: Refund queue `/remboursements`

**Files:**
- Create: `lib/refund-queue.ts`, `app/d/[slug]/remboursements/page.tsx`, `app/d/[slug]/remboursements/actions.ts`
- Modify: `app/d/[slug]/layout.tsx` (nav entry with badge, icon `Undo2`), `lib/i18n/fr.ts`, `en.ts`

**Interfaces:**
- Consumes: `toRefundTask`, `RefundTask` (Task 2); `mark_refund_done` RPC (existing).
- Produces:
  - `loadRefundQueue(studioId: string, now = new Date()): Promise<RefundTask[]>`: refunds with status `manual_required` or `failed` for the studio, joined to the booking (reference, guest, currency) and payment (method, payer_phone); oldest first. Session client (RLS).
  - `countRefundTasks(studioId: string): Promise<number>`: try/catch → 0.
  - Action `markRefundDone(slug, form)` (form: `refundId` uuid, `reference` optional ≤80) → `mark_refund_done` → redirect `?result=done` or `?result=not_allowed` (already handled or not this studio) / `invalid` / `failed`.

Page: title "Remboursements", one line of help ("Renvoyez l'acompte au client par le même moyen, puis notez la référence."), a list: amount (timecode), guest name + phone, booking reference linking to `/d/[slug]/r/[ref]`, reason label (fr: `declined` "Demande refusée", `request_expired` "Demande expirée", `studio_cancel` "Annulée par le studio", `client_cancel` "Annulée par le client", `late_payment` "Paiement en retard", `manual` "Manuel"), original method and payer phone if known, age ("depuis {n} h" under 48 h, "depuis {n} j" after, in `rec-ink` from 48 h), and a form: reference input + "Remboursement effectué". Empty state: "Aucun remboursement en attente."

- [ ] **Step 1: Write a failing test** for the age label: `refundAgeLabel(ageHours: number): { text: string; late: boolean }` in `lib/refunds.ts`: `5` → `{ text: "depuis 5 h", late: false }`, `47` → `"depuis 47 h"`, `48` → `{ text: "depuis 2 j", late: true }`, `0` → `"depuis 0 h"`. (French only, dashboard rule.)

- [ ] **Step 2: Run** `npx vitest run tests/refunds.test.ts`. Expected: FAIL.

- [ ] **Step 3: Implement** the label, loader, action, page and nav entry.

- [ ] **Step 4: Verify.** Tests, typecheck, lint clean. In the preview: the refunds from Task 4 are listed with the late-payment one if any; mark one done with reference `TEST-1` → it leaves the list, the badge drops by one, `refunds.manual_reference = 'TEST-1'`. Clean up with `execute_sql`: delete the test bookings from Task 4 by reference (payments, refunds, events and email_log rows cascade) and put `demo-abidjan` back in `instant` mode.

- [ ] **Step 5: Commit** `feat(dashboard): manual refund queue`.

---

### Task 6: Docs and plan

**Files:**
- Modify: `CLAUDE.md` (new "Requests and cancellations (week 4A)" section; Layout lists `/r/[ref]` and `/remboursements`; Database guards gains the `status_via_rpc_only` line; Pending: request-expiry email waits for `app-tick`), vault hub `studio-booking.md` (routes, status), vault `Payments.md` (refund queue), vault `8-Week Plan.md`

- [ ] **Step 1:** Update the docs above.
- [ ] **Step 2:** Tick "Approve or decline requests" in `8-Week Plan.md`; change "Cancellations, refunds and manual refund queue" to note "(studio side done; guest cancel in Plan B)" and leave it open.
- [ ] **Step 3: Final check.** `npx vitest run` (all green, count reported), `npm run typecheck`, `npm run lint`.
- [ ] **Step 4: Commit** `docs: week 4A requests and refunds`.

---

## Not in this plan

- Guest cancellation with the tiered `refund_rule` and the lookup page: Plan B.
- Email for an expired request: `expire_requests()` runs in SQL with no app URL; the guest email waits for the `app-tick` HTTP job (Plan C / once deployed). The refund still lands in the queue.
- Refund reminders and 24/48/72 h escalation emails: week 5.
- Automated refunds for `pending` (online provider) refunds: week 5 with Stripe.
