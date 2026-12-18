# Week 4B: Booking Lookup and Guest Cancellation Implementation Plan

> **Status (2026-12-17): DONE.** Tasks 1–7 built with TDD, checked in the browser on demo-abidjan, one fresh Opus review, 4 fixes (migration `v5_lookup_review_fixes`). Deferred minors are in CLAUDE.md Pending. Session log: `Vault/Projects/studio-booking/Session-Logs/2026-12-17-18-13-week4b-lookup-guest-cancel.md`.

> **For agentic workers:** REQUIRED SUB-SKILL: Use superpowers:subagent-driven-development or superpowers:executing-plans to implement this plan task-by-task. Steps use checkbox (`- [ ]`) syntax for tracking.

**Goal:** A guest opens `/mes-reservations` on the studio's site, types their phone number, receives a 6-digit code by email, sees their upcoming bookings, and can cancel one; the refund follows the studio's tiered refund rule and lands in the studio's `/remboursements` queue.

**Architecture:** Guests have no accounts. A code request finds the guest's upcoming bookings by phone (studio-scoped), stores a hashed code in `lookup_codes` (service role only) and emails it to the address(es) on those bookings. A correct code turns the row into a 30-minute lookup session: a random token in an httpOnly cookie, its SHA-256 in `lookup_codes.session_hash`, bound to the studio. Cancelling calls a security-definer `cancel_booking_by_client()` (service role only) that re-checks studio and phone, computes the refund from the booking's `refund_rule_snapshot` and writes the refund row in the same transaction. A pure TypeScript mirror of the refund rule shows the amount before the guest confirms.

**Tech Stack:** Next.js 16 (server actions, `cookies()`, `useActionState`), Supabase Postgres (plpgsql), Zod 4, `node:crypto`, `libphonenumber-js` (existing `toE164`), Resend via the existing sender, Vitest.

**Spec:** Decisions of 2026-12-17 (this conversation): week 4 split A/B/C; Plan B = "booking lookup on the public site (phone + one-time email code, lookup_codes) and guest cancellation with the tiered refund_rule". CLAUDE.md V1 scope: "booking lookup (phone number + one-time code sent by email)", "cancellations with refund rules", "Collect only name, phone, email from guests". Refund rule default: `{"tiers":[{"hours_before":48,"percent":100},{"hours_before":24,"percent":50},{"hours_before":0,"percent":0}]}`. Plan A (`docs/superpowers/plans/2026-12-17-week4a-requests-cancellations.md`) for the refund queue and RPC conventions.

## Global Constraints

- Guest actions go through server actions with the service client (`createAdminClient`), never direct client queries. `lookup_codes` stays service-role only (RLS on, no policies).
- The studio always comes from the request host (`normalizeHost(headers().get("host"))` + `loadCatalog`), never from a form field. Every lookup query is filtered by that studio's id.
- Phones are matched in E.164 via `toE164(raw, studio.country)` from `lib/booking.ts`.
- Never put the phone, email or code in a URL. State between steps lives in the client component's action state; the session lives in an httpOnly cookie.
- Codes: 6 digits from `crypto.randomInt`, stored only as SHA-256 hex of `${lookupId}:${code}`, valid 10 min, 5 wrong attempts max, only the newest unconsumed code of a phone counts, at most 3 codes per phone per studio per hour. Compare with `crypto.timingSafeEqual`.
- Session: cookie `lookup_session`, httpOnly, `sameSite: "lax"`, `secure` in production, `path: "/"`, max age 30 min; random 32-byte token (base64url), DB keeps only its SHA-256.
- Code request answers the same thing whether or not the phone has bookings (no enumeration).
- Refund: `pending_approval` cancelled by the guest → 100%; `confirmed` → tier from the booking's `refund_rule_snapshot` (fall back to `studios.refund_rule` if the snapshot has no non-empty `tiers` array). Tier = the one with the largest `hours_before` such that hours until start ≥ `hours_before`; none → 0%. Amount = floor(paid × percent / 100) in minor units. 0 → no refund row. Holds can't be cancelled by the guest (they expire; only `apply_payment_success()` leaves `hold`).
- Refund rows: reason `client_cancel`, status `manual_required` for provider `manual`, `pending` otherwise; idempotent on `(payment_id, reason)`.
- Migrations in `supabase/migrations/` with grants; apply with the Supabase MCP to `mvkwmutuwdlaefspuguq`; hand-patch `lib/database.types.ts`.
- Guest-facing copy in `lib/i18n/fr.ts` and `en.ts` (both, the studio's `locale` decides). Public pages: stone canvas, `StudioHeader`, black pill submit (`pillCls`), type scale 12/14/18/22/32, inputs 16px, mobile first, brand colour only as a small accent.
- No new npm dependency. Not a git repo yet: skip commit steps.

## Review Focus

1. **Phone typed another way** (`07 07 07 07 07` vs `+225 0707070707`): both normalize to the same E.164 and find the bookings; an unparsable phone gets the same generic answer (no error that reveals anything). Test in Task 2 (`toE164` cases already exist; add the lookup normalization test).
2. **Guessing codes**: after 5 wrong attempts the right code is refused too, and a 4th code request in the hour sends nothing. Tests in Task 1 (SQL attempts) and Task 2 (`codeRequestAllowed`).
3. **Exactly on a tier boundary** (48 h 00 min before) gives the higher refund (100%), 47 h 59 min gives 50%; after the start the cancel is refused (`started`). Same case table in Task 1 (SQL) and Task 2 (TS).
4. **A session from studio A used on studio B's site** (same browser, two subdomains or a copied cookie): sees nothing of studio A and can't cancel its bookings. Test in Task 1 (`wrong_studio:not_found`) and checked in Task 5.
5. **Double tap on "Annuler"**: second call returns `not_cancellable`, no second refund row, no second email. Test in Task 1 (`again:not_cancellable`), mapping in Task 5.

---

## File Structure

| File | Responsibility |
|------|----------------|
| `supabase/migrations/20261217120000_v5_guest_cancel.sql` | Lookup session columns, `verify_lookup_code`, `refund_percent`, `queue_refund`, `cancel_booking_by_client` |
| `supabase/tests/guest_cancel.sql` | Rollback SQL test |
| `lib/guest-refund.ts` | Pure: `RefundRule`, `refundPercent`, `guestRefund` |
| `lib/lookup-code.ts` | Pure: code/token generation, hashing, limits |
| `lib/lookup.ts` | Server: request code, verify code, read session, list bookings (service role) |
| `lib/email/templates.ts`, `lib/email/send.ts` | Lookup code email; guest/studio cancel emails; sender without a booking |
| `app/s/[host]/mes-reservations/page.tsx`, `actions.ts`, `lookup-form.tsx` | Lookup flow, list, cancel |
| `app/s/[host]/page.tsx`, `app/s/[host]/reserver/details-form.tsx` | Links to `/mes-reservations` |

---

### Task 1: Lookup sessions and guest cancellation in the database

**Files:**
- Create: `supabase/migrations/20261217120000_v5_guest_cancel.sql`, `supabase/tests/guest_cancel.sql`
- Modify: `lib/database.types.ts`

**Interfaces:**
- Produces (all `security definer`, `set search_path = ''`, revoked from `public, anon, authenticated`; called by the server with the service role):
  - `alter table lookup_codes add column session_hash text unique, add column session_expires_at timestamptz`.
  - `verify_lookup_code(p_lookup uuid, p_code_hash text, p_session_hash text) returns text`: locks the row; `'expired'` if `consumed_at` not null or `expires_at <= now()`; `'locked'` if `attempts >= 5`; wrong hash → `attempts + 1`, returns `'wrong'` (or `'locked'` when that was the 5th); right hash → `consumed_at = now()`, `session_hash = p_session_hash`, `session_expires_at = now() + 30 min`, returns `'ok'`.
  - `refund_percent(p_rule jsonb, p_hours numeric) returns int` (immutable): percent of the tier with the largest `hours_before <= p_hours`; 0 if none.
  - `queue_refund(p_booking uuid, p_reason text, p_percent int) returns text`: like Plan A's `queue_full_refund` but amount = `floor(amount_minor * p_percent / 100)`; returns `'none'` when nothing was paid or the amount is 0. `queue_full_refund(b, r)` is replaced by `select queue_refund(b, r, 100)` (same results).
  - `cancel_booking_by_client(p_booking uuid, p_studio uuid, p_phone text) returns text` → refund outcome. Locks the booking. Errors: `not_found` (P0002: no booking with that id, studio and `guest_phone`), `not_cancellable` (22023: status not `pending_approval`/`confirmed`), `started` (22023: `lower(during) <= now()`). Sets `status = 'cancelled_by_client'`, `cancelled_at = now()`, `request_expires_at = null`. Percent: 100 for `pending_approval`; else `refund_percent(rule, extract(epoch from lower(during) - now()) / 3600)` with rule = snapshot if `jsonb_typeof(snapshot->'tiers') = 'array'` and non-empty, else the studio's `refund_rule`. Refund reason `client_cancel`.

- [x] **Step 1: Write the SQL test** `supabase/tests/guest_cancel.sql` (style of `requests_cancellations.sql`: `pg_temp` helpers, rollback via `raise exception 'RESULT %'`). Fixtures use the default rule as snapshot and sessions starting at `now() + interval` values. Header:

```
-- Expected:
--   pct:100/100/50/50/0/0 bad_rule:0
--   pending:manual_required/6000 c48:manual_required/6000 c47:manual_required/3000 c23:none
--   again:not_cancellable started:started wrong_phone:not_found wrong_studio:not_found hold:not_cancellable
--   fallback:manual_required/3000 stripe:pending
--   code_wrong:wrong code_ok:ok session:true code_reuse:expired
--   lock:wrong/wrong/wrong/wrong/locked right_after_lock:locked old_code:expired
--   full_refund_compat:manual_required/6000
```

Cases: `pct` = `refund_percent(default, h)` for h = 72, 48, 47.99, 24, 23.99, 0; `bad_rule` = `refund_percent('{}', 72)`. Bookings paid 6000: `pending` = a `pending_approval` cancel (100%); `c48` = confirmed starting in exactly 48 h + 1 min; `c47` = in 47 h; `c23` = in 23 h (0% → `none`, no refund row); `again` = cancel `c48` twice; `started` = confirmed started 1 h ago; `wrong_phone` / `wrong_studio` = right booking id with another phone / a random studio id; `hold` = a hold; `fallback` = snapshot `'[]'`, start in 30 h (studio rule → 50%); `stripe` = provider `stripe` confirmed in 72 h. Codes: insert a code row (hash of `id:123456`), verify with a wrong hash then the right one; `session` = `session_hash` set and `session_expires_at > now()`; `code_reuse` = verify again; `lock` = new row, 5 wrong tries then the right one; `old_code` = a row with `expires_at` in the past. `full_refund_compat` = Plan A's `decline_request` on a paid request still refunds 6000.

- [x] **Step 2: Run it before the migration** with `execute_sql`. Expected: `RESULT` shows errors such as `function public.refund_percent(jsonb, numeric) does not exist` for every case (or the first statement fails with that error).

- [x] **Step 3: Write and apply the migration** (`apply_migration`, name `v5_guest_cancel`).

- [x] **Step 4: Re-run the test.** Expected: `RESULT` equals the header line exactly. Also re-run `requests_cancellations.sql`: unchanged.

- [x] **Step 5: Patch `lib/database.types.ts`**: `lookup_codes` Row/Insert/Update gain `session_hash: string | null`, `session_expires_at: string | null`; Functions gain `verify_lookup_code` (`p_lookup, p_code_hash, p_session_hash` → string) and `cancel_booking_by_client` (`p_booking, p_studio, p_phone` → string). `npm run typecheck` clean.

- [x] ~~**Step 6: Commit** `feat(db): lookup sessions and guest cancellation with tiered refunds`.~~ (skipped: folder is not a git repo)

---

### Task 2: Pure refund and code helpers

**Files:**
- Create: `lib/guest-refund.ts`, `lib/lookup-code.ts`
- Test: `tests/guest-refund.test.ts`, `tests/lookup-code.test.ts`

**Interfaces:**
- Produces:
  - `RefundRule = z.object({ tiers: z.array(z.object({ hours_before: z.number().min(0), percent: z.number().int().min(0).max(100) })).min(1) })`, `type RefundRule`.
  - `refundPercent(rule: RefundRule, hoursBefore: number): number` — same rule as SQL `refund_percent`.
  - `guestRefund(args: { status: string; start: Date; now: Date; paidMinor: number; snapshot: unknown; studioRule: unknown }): { percent: number; amountMinor: number }` — 100 for `pending_approval`; tiered for `confirmed` (snapshot if it parses with `RefundRule`, else `studioRule`, else 0); `amountMinor = Math.floor(paidMinor * percent / 100)`; `{0,0}` for any other status or a started session.
  - `newCode(): string` (6 digits, leading zeros kept), `newSessionToken(): string` (32 random bytes, base64url), `sha256Hex(s: string): string`, `codeHash(lookupId: string, code: string): string` = `sha256Hex(\`${lookupId}:${code}\`)`, `sameHash(a: string, b: string): boolean` (timing-safe, false on length mismatch).
  - Constants: `CODE_TTL_MINUTES = 10`, `CODE_MAX_ATTEMPTS = 5`, `CODES_PER_HOUR = 3`, `SESSION_MINUTES = 30`, `SESSION_COOKIE = "lookup_session"`.
  - `codeRequestAllowed(recentCount: number): boolean` → `recentCount < CODES_PER_HOUR`.
  - `CodeInput = z.string().trim().regex(/^\d{6}$/)`.

- [x] **Step 1: Write failing tests.**
  - `refundPercent(DEFAULT, h)` for h = 72, 48, 47.99, 24, 23.99, 0 → 100, 100, 50, 50, 0, 0 (same table as Task 1's `pct`); unsorted tiers give the same results.
  - `guestRefund` confirmed, start = now + 47 h, paid 6000, default snapshot → `{ percent: 50, amountMinor: 3000 }`; pending_approval at now + 2 h → `{ 100, 6000 }`; confirmed with snapshot `[]` and studio rule default at now + 30 h → `{ 50, 3000 }`; paid 3333 at 50% → 1666; started → `{ 0, 0 }`; `hold` → `{ 0, 0 }`.
  - `newCode()` matches `/^\d{6}$/` over 200 draws; `newSessionToken()` length 43 and differs between calls; `codeHash("id","123456")` equals `sha256Hex("id:123456")`; `sameHash` true/false/false-on-length.
  - `codeRequestAllowed(2)` true, `(3)` false.
  - Lookup normalization: `toE164("07 07 07 07 07", "CI")` and `toE164("+225 0707070707", "CI")` are equal.

- [x] **Step 2: Run** `npx vitest run tests/guest-refund.test.ts tests/lookup-code.test.ts`. Expected: FAIL, modules not found.

- [x] **Step 3: Implement** both files (`node:crypto` only; no server imports).

- [x] **Step 4: Run** the same command. Expected: PASS.

- [x] ~~**Step 5: Commit** `feat: guest refund rule and lookup code helpers`.~~ (skipped: folder is not a git repo)

---

### Task 3: Emails for codes and guest cancellations

**Files:**
- Modify: `lib/email/templates.ts`, `lib/email/send.ts`, `lib/i18n/fr.ts`, `lib/i18n/en.ts`
- Test: `tests/email.test.ts`

**Interfaces:**
- Produces:
  - `renderLookupCodeEmail(data: { studioName: string; code: string }, locale: Locale): RenderedEmail` — fr subject `"{studio} · Votre code : {code}"`, body says the code is valid 10 minutes and to ignore the email if they didn't ask; code shown large in Geist-like monospace (`Menlo,monospace`), escaped.
  - `EmailKind` gains `"client_cancel_confirmed"` (to the guest: "Votre annulation est enregistrée.", refund line when `refundMinor > 0`, else "Selon les conditions du studio, l'acompte n'est pas remboursé.") and `"client_cancelled"` (to the studio `contact_email`: guest name + phone row, refund line "Acompte à rembourser : {refund}" when > 0, link to `dashboardUrl`).
  - `sendBookingEmail` args: `bookingId: string | null`, optional `idempotencyKey?: string` (default `${bookingId}:${kind}`), and `kind: EmailKind | "lookup_code"`. With a null booking the `email_log` row has `booking_id = null` (no dedupe index applies).

- [x] **Step 1: Write failing tests**: lookup code email contains `482913` in subject and text and escapes the studio name; `client_cancel_confirmed` with `refundMinor: 3000` contains `formatMoney(3000, "XOF", "fr")`, with 0 contains `n'est pas remboursé`; `client_cancelled` text contains the guest phone and `dashboardUrl`; English subjects for both kinds match `/cancel/i`.
- [x] **Step 2: Run** `npx vitest run tests/email.test.ts`. Expected: new cases FAIL.
- [x] **Step 3: Implement** templates, copy (fr, en) and the sender change.
- [x] **Step 4: Run** `npx vitest run` and `npm run typecheck`. Expected: all pass, clean.
- [x] ~~**Step 5: Commit** `feat(email): lookup code and guest cancellation emails`.~~ (skipped: folder is not a git repo)

---

### Task 4: Lookup flow (phone → code → session)

**Files:**
- Create: `lib/lookup.ts`, `app/s/[host]/mes-reservations/actions.ts`, `app/s/[host]/mes-reservations/lookup-form.tsx`, `app/s/[host]/mes-reservations/page.tsx`
- Modify: `lib/i18n/fr.ts`, `en.ts`

**Interfaces:**
- Consumes: Task 1 (`verify_lookup_code`, session columns), Task 2 helpers, Task 3 `renderLookupCodeEmail`, `sendBookingEmail` with null booking.
- Produces:
  - `lib/lookup.ts` (`import "server-only"`):
    - `requestLookupCode(studio: { id: string; name: string; country: string; locale: string | null }, rawPhone: string): Promise<{ phone: string | null }>` — normalizes; if valid, counts the phone's codes in the last hour (`codeRequestAllowed`), finds distinct `guest_email` (not null) of the phone's bookings with `upper(during) > now()` and status in `hold, pending_approval, confirmed` (max 3 addresses), inserts a `lookup_codes` row (`expires_at = now + 10 min`), stores `codeHash(row.id, code)`, emails each address. Always returns the normalized phone (or null) and never reveals whether anything was sent.
    - `verifyLookupCode(studioId: string, phone: string, code: string): Promise<{ ok: true; token: string } | { ok: false; error: "wrong" | "locked" | "expired" }>` — newest unconsumed row for `(studio, phone)`; none → `expired`; calls `verify_lookup_code(id, codeHash(id, code), sha256Hex(token))`.
    - `readLookupSession(studioId: string): Promise<{ phone: string } | null>` — cookie `lookup_session` → `sha256Hex` → row with that `session_hash`, same `studio_id`, `session_expires_at > now()`.
    - `loadGuestBookings(studioId: string, phone: string, now: Date): Promise<GuestBooking[]>` where `GuestBooking = { id; reference; status; start: Date; end: Date; room: string; service: string | null; totalMinor; depositMinor; paidMinor: number; currency: Currency; refundRuleSnapshot: unknown }` — bookings of that phone with `upper(during) > now()` and status in `hold, pending_approval, confirmed, cancelled_by_client, cancelled_by_studio, declined`, soonest first; `paidMinor` = succeeded payment amount or 0.
  - Server actions (`actions.ts`): `sendCode(_: LookupState, form)` and `checkCode(_: LookupState, form)` for `useActionState`, with `type LookupState = { step: "phone" } | { step: "code"; phone: string; error?: "wrong" | "locked" | "expired" | "invalid" }`. `checkCode` on success sets the cookie (Global Constraints values) and `redirect("/mes-reservations")`. The phone stays in action state (client memory), never in a URL.
  - Page: with a valid session → the list (Task 5); otherwise `<LookupForm>`; `?result=` messages; "Changer de numéro" clears the cookie (`signOut` action).

Copy (fr): title "Mes réservations", phone step "Entrez le numéro de téléphone utilisé pour réserver.", button "Recevoir un code", code step "Si une réservation existe pour ce numéro, un code à 6 chiffres vient d'être envoyé à l'adresse e-mail utilisée. Il est valable 10 minutes.", button "Voir mes réservations", errors: wrong "Code incorrect.", locked "Trop d'essais. Demandez un nouveau code.", expired "Code expiré. Demandez un nouveau code.", invalid "Entrez les 6 chiffres du code.", link "Renvoyer un code". English equivalents.

- [x] **Step 1: Implement** `lib/lookup.ts`, the actions, the form (client component: `useActionState`; phone `type="tel"` `autoComplete="tel"`; code `inputMode="numeric"` `autoComplete="one-time-code"`; inputs 16px) and the page. This task's logic is DB-bound and has no unit test setup: its gates are the Task 1 SQL test, the Task 2 helpers and the check below.
- [x] **Step 2: Verify.** `npx vitest run`, `npm run typecheck`, `npm run lint` clean. In the preview on `demo-abidjan`'s public site, with one confirmed paid test booking made by `execute_sql` (email `verif@example.invalid`, start in 30 h):
  - Request a code with the phone typed in local format. Expected: the dev log shows `email skipped … lookup_code`, and one `lookup_codes` row exists for the E.164 phone.
  - The real code isn't readable (only its hash is stored), so set that row's `code_hash` with `execute_sql` to `codeHash(id, "123456")` (computed with `node -e`).
  - Enter `654321` → "Code incorrect."; then `123456` → the list shows the booking, and the `lookup_session` cookie is httpOnly.
  - An unknown phone → the same message, and no `lookup_codes` row.
- [x] ~~**Step 3: Commit** `feat(public): booking lookup with emailed code`.~~ (skipped: folder is not a git repo)

---

### Task 5: My bookings list and guest cancellation

**Files:**
- Modify: `app/s/[host]/mes-reservations/page.tsx`, `actions.ts`, `lib/i18n/fr.ts`, `en.ts`

**Interfaces:**
- Consumes: `readLookupSession`, `loadGuestBookings` (Task 4), `guestRefund` (Task 2), `cancel_booking_by_client` (Task 1), Task 3 email kinds.
- Produces: action `cancelMyBooking(form)` (form: `bookingId` uuid) → reads the session (none → `redirect("/mes-reservations")`), calls `cancel_booking_by_client(bookingId, studio.id, session.phone)` with the admin client, maps errors `not_found | not_cancellable | started` (else `failed`), sends `client_cancel_confirmed` to the booking email and `client_cancelled` to the studio `contact_email` (if set, `dashboardUrl = ${appUrl()}/d/${slug}/remboursements`), `refundMinor` read from the `client_cancel` refund row; email in try/catch; `revalidateTag(hostTag(host), "max")` is not needed (busy ranges are live). Redirects `/mes-reservations?result=cancelled` or `?result=<error>`.

List item: day + time (studio TZ), room, service, status label (reuse wording: "En attente de paiement", "En attente de validation", "Confirmée", "Annulée", "Refusée"), reference (timecode), total and deposit paid. For `pending_approval`/`confirmed` before start: a `<details>` "Annuler la réservation" whose body states the refund from `guestRefund` ("Remboursement : {amount} ({percent} %)" or "Selon les conditions du studio, l'acompte de {paid} n'est pas remboursé.") and a confirm button "Confirmer l'annulation". Under the list: the studio's refund rule in words, built from the tiers ("Plus de 48 h avant : 100 % · 24 à 48 h : 50 % · Moins de 24 h : 0 %"). Empty state: "Aucune réservation à venir pour ce numéro." plus a link to `/reserver`.

- [x] **Step 1: Write a failing test** for the rule sentence: `refundRuleLines(rule: RefundRule, locale: Locale): string[]` in `lib/guest-refund.ts`; default rule fr → `["Plus de 48 h avant : 100 %", "24 à 48 h avant : 50 %", "Moins de 24 h avant : 0 %"]`; a one-tier rule `{hours_before:0, percent:100}` → `["Remboursement intégral jusqu'au début"]`.
- [x] **Step 2: Run** `npx vitest run tests/guest-refund.test.ts`. Expected: FAIL.
- [x] **Step 3: Implement** `refundRuleLines`, the list, the cancel action and copy.
- [x] **Step 4: Verify.** Tests, typecheck, lint clean. In the preview with the session from Task 4: the test booking (start in 30 h) shows "Remboursement : … (50 %)"; cancel → `?result=cancelled`, status "Annulée", a `client_cancel` row `manual_required` with half the deposit appears on `/d/demo-abidjan/remboursements`, dev log shows both emails; tapping the old form again → "Cette réservation ne peut plus être annulée." Copy the `lookup_session` cookie value and call the page with it on another studio host if one exists, or check with `execute_sql` that `readLookupSession` filters by `studio_id` (Review Focus 4). Delete the test rows afterwards.
- [x] ~~**Step 5: Commit** `feat(public): guest cancellation with tiered refund`.~~ (skipped: folder is not a git repo)

---

### Task 6: Links, docs and plan

**Files:**
- Modify: `app/s/[host]/page.tsx` (footer link "Mes réservations"), `app/s/[host]/reserver/details-form.tsx` (held/instructions screen: "Retrouver ma réservation" link), `CLAUDE.md` ("Booking lookup and guest cancel (week 4B)" section, Layout, Pending), vault hub, `Payments.md`, `8-Week Plan.md`

- [x] **Step 1:** Add the two links (text links, `text-ink-2`, underline on hover).
- [x] **Step 2:** Update the docs; tick "Guest cancellation with the tiered refund rule" and "Booking lookup (phone + email code)".
- [x] **Step 3: Final check.** `npx vitest run`, `npm run typecheck`, `npm run lint`.
- [x] ~~**Step 4: Commit** `docs: week 4B lookup and guest cancel`.~~ (skipped: folder is not a git repo)

---

## Not in this plan

- "Delete my data" path (GDPR / law 2013-450): next to lookup but a separate change; ask before adding.
- Releasing an unpaid hold by the guest (only `apply_payment_success()` leaves `hold`; holds expire).
- A "Gérer ma réservation" link inside booking emails (needs the studio's public URL in emails sent from the app host).
- Per-IP rate limiting of code requests (per-phone limit only in v1).

---

## Decisions confirmed 2026-12-17 (amendments; they override the tasks above where they differ)

- Guest cancels a `pending_approval` request → 100% (as written).
- Code emailed to each distinct address on that phone's bookings, max 3 (as written), **widened to every booking of the phone at this studio, newest first** (not only upcoming), so a guest with only past bookings can still sign in to delete their data.
- **0% refund → a refund row is still written**: `amount_minor = 0`, `status = 'succeeded'`, `handled_at = now()`. Migration relaxes `refunds_amount_minor_check` to `>= 0`. Never in the `/remboursements` queue (it lists `manual_required`/`failed`). `queue_refund` returns `'none'` only when nothing was paid. Task 1 header: `c23:succeeded/0`.
- **Delete my data is in scope** (Task 7 below): anonymize, refuse until settled, this studio only.
- Unpaid holds stay non-cancellable by the guest; "manage booking" email link and per-IP limits stay out.

### Task 7: Delete my data (GDPR / law 2013-450)

**Files:** migration `v5_guest_cancel` (same file), `supabase/tests/guest_cancel.sql`, `lib/database.types.ts`, `app/s/[host]/mes-reservations/{page.tsx,actions.ts}`, i18n, dashboard spots that read `guest_phone`.

**Interfaces:**
- `alter table bookings alter column guest_phone drop not null` (the E.164 check stays; null passes).
- `forget_guest(p_studio uuid, p_phone text) returns text` (security definer, service role only): `'has_upcoming'` when a booking of that phone at that studio has status `hold|pending_approval|confirmed` and `upper(during) > now()`; `'refund_open'` when one of its refunds is `pending|processing|failed|manual_required`; else anonymizes every booking of that phone at that studio (`guest_name = 'Client supprimé'`, `guest_phone = null`, `guest_email = null`, `guest_note = null`), sets `payments.payer_phone = null` on their payments, deletes `email_log` rows of the studio sent to those addresses, deletes the studio's `lookup_codes` of that phone (ends the session), returns `'ok'` (also when there was nothing to anonymize).
- Action `forgetMyData()`: session required; calls `forget_guest`; on `ok` clears the cookie and redirects `?result=forgotten`; else `?result=has_upcoming|refund_open`. No confirmation email (the address is gone).
- Page: a "Mes données" section under the list with a two-step `<details>` "Supprimer mes données" explaining what is kept (dates, amounts, for the studio's accounts) and what is erased.
- Dashboard: a null phone shows "—" with no `tel:` link.

**SQL test cases** (header additions): `forget_upcoming:has_upcoming forget_refund:refund_open forget_ok:ok anon:Client supprimé/null/null codes_left:0 other_studio_kept:true`.
