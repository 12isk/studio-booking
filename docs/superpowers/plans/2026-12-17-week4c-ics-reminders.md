# Week 4C: Calendar Feed, Reminders, Expired-Request Email, Studio Digest Implementation Plan

> **Status (2026-12-17): DONE.** Tasks 1–6 built with TDD, tick route checked with curl, digest with a fixed clock, feed and `/agenda` in the browser. One fresh Opus review: 2 Important fixed (migration `v6_reminder_review_fixes`), 6 minors deferred, then fixed the same day with TDD (migration `v6_expiry_notify_attempts`).

> **For agentic workers:** REQUIRED SUB-SKILL: Use superpowers:subagent-driven-development or superpowers:executing-plans to implement this plan task-by-task. Steps use checkbox (`- [ ]`) syntax for tracking.

**Goal:** Staff subscribe to a private calendar link that shows their studio's sessions; guests get an email 24 h and 2 h before a confirmed session and when their request expires; each studio gets one evening email listing tomorrow's sessions.

**Architecture:** One protected route handler `/api/cron/tick` (Bearer `CRON_SECRET`, service role) runs four idempotent jobs: 24 h reminders, 2 h reminders, expired-request emails, studio digests. Each job picks due rows with a time window plus a "done" column, sends through the existing `sendBookingEmail` (which dedupes on `email_log (booking_id, kind)` when Resend is configured), then stamps the column. Decisions about *when* something is due live in pure, tested functions in `lib/tick.ts`. The calendar feed is a route handler `/api/ics/[token]` that maps a member's `ics_token` to their studio and renders bookings with a pure `lib/ics.ts`. Until the app URL exists, the tick is called by hand locally; scheduling (pg_cron + pg_net `app-tick`) is a later step.

**Tech Stack:** Next.js 16 route handlers, Supabase Postgres (plpgsql RPC, columns, partial indexes), Zod 4, `node:crypto` (`timingSafeEqual`), Resend via `lib/email/send.ts`, Vitest. No new dependency.

**Spec:** Handoff `docs/superpowers/handoff-2026-12-17-plan-c.md` (scope: .ics feed with copy + regenerate, 24 h guest reminder via `/api/cron/tick` + `CRON_SECRET`, expired-request email). Answers of 2026-12-17: reminders **24 h and 2 h**; feed shows **guest name + phone**; token **per member** (`studio_members.ics_token`); studio gets a **daily digest**. CLAUDE.md: store UTC, convert at the edges; French first; secrets in env; migrations with grants.

## Global Constraints

- Tick route: `GET` and `POST` `/api/cron/tick`, header `Authorization: Bearer <CRON_SECRET>`, compared with `crypto.timingSafeEqual` on equal-length buffers. No `CRON_SECRET` set → 503 `{"error":"not_configured"}`. Wrong/missing header → 401. Success → 200 JSON `{ reminders24, reminders2, expired, digests }` (counts of emails attempted). Each job handles at most 50 rows per tick. One job failing is logged and does not stop the others.
- All tick and feed reads use `createAdminClient()` (service role). `/api/` is already outside the `proxy.ts` matcher, so the routes live on the app host only.
- Due windows (pure, in `lib/tick.ts`; `lead` = 24 h or 2 h):
  - A reminder of lead L is due when `status = 'confirmed'`, its column is null, `guest_email` is not null, `now < start`, `start − now ≤ L`, and the booking was made before the reminder moment: `created_at ≤ start − L`. 24 h is not sent once `start − now ≤ 2 h` (the 2 h one covers it); the tick then stamps `reminder_sent_at` without sending.
  - Expired-request email: `status = 'declined'`, `cancel_reason = 'request_expired'`, `expiry_notified_at` null, `guest_email` not null, `cancelled_at > now − 48 h` (no backfill of old rows).
  - Digest: studio live (`went_live_at` not null), `contact_email` not null, local hour (studio `timezone`) ≥ **18**, `digest_sent_on` is null or before the local date. Content = the studio's `confirmed` + `pending_approval` bookings whose start falls on the **next local date**. No bookings → no email, still stamped.
- Stamp after the send unless the result is `"failed"` (then the next tick retries). `"skipped"` (no Resend env) and `"duplicate"` stamp too, so local dev doesn't log on every tick.
- Email kinds: `booking_reminder` (24 h), `booking_reminder_2h`, `request_expired` (guest, booking emails, deduped by `email_once`), `studio_digest` (studio, `bookingId: null`, `idempotencyKey: digest:<studio_id>:<local date>`).
- Feed: `GET /api/ics/[token]`, token must be a UUID (Zod) else 404; unknown token → 404 (same body). `Content-Type: text/calendar; charset=utf-8`, `Cache-Control: private, no-store`, `Content-Disposition: inline; filename="<slug>.ics"`. Events: bookings with status `confirmed`, `pending_approval`, `completed` whose start is within [now − 30 days, now + 180 days]. Times in UTC (`DTSTART:20261221T140000Z`), `X-WR-TIMEZONE` = studio timezone, `X-WR-CALNAME` = studio name. `UID:<booking id>@studio-booking`. SUMMARY `<room> · <guest name>`, prefixed `À valider · ` for `pending_approval`. DESCRIPTION: guest name, phone (or "—"), reference, status label, dashboard link `appUrl()/d/<slug>/r/<reference>`. RFC 5545: CRLF line ends, escape `\ ; , \n`, fold lines at 75 octets (UTF-8 safe).
- Regenerate: RPC `regenerate_ics_token(p_studio uuid) returns uuid`, security definer, for `auth.uid()`'s own membership only; `not_allowed` (42501) if not a member. Staff can't update `studio_members` under RLS (owner-only write), hence the RPC.
- Copy: all strings in `lib/i18n/fr.ts` and `en.ts`; guest emails in the studio's `locale`. Dashboard follows the "control room" tokens (radius: controls 8, panels 16; `.timecode` for the URL).
- Migrations in `supabase/migrations/` applied with the Supabase MCP to `mvkwmutuwdlaefspuguq`; hand-patch `lib/database.types.ts`. Not a git repo: skip commit steps.

## Review Focus

1. **Session booked 3 h before it starts:** no 24 h reminder at all (stamped silently), one 2 h reminder. Booked 30 min before: no reminder. Test: `reminderDue` cases in Task 2.
2. **Tick down for a day, then back:** a booking now 1 h away whose 24 h reminder never went gets only the 2 h one; a request expired 3 days ago gets no email. Tests: `reminderDue` catch-up case (Task 2), SQL window in Task 4 checked against a fixture `cancelled_at = now() − 3 days`.
3. **Paris DST evening:** digest for the night of the last Sunday of March / October picks the right next-day bookings and fires once (local 18:00, not UTC 18:00). Test: `digestTarget` with `Europe/Paris` on 2027-03-27/28 and 2027-10-30/31 (Task 2).
4. **Calendar text with commas, semicolons, accents, and a long name:** feed stays valid (escaped, folded on UTF-8 boundaries, CRLF). Test: `renderIcs` cases in Task 3.
5. **Old link after "Régénérer":** returns 404; the new link works; another member's link still works. Test: SQL in Task 1 (`regen:changed other_kept:true outsider:not_allowed`), checked in the browser in Task 5.

---

## File Structure

| File | Responsibility |
|------|----------------|
| `supabase/migrations/20261218090000_v6_ics_reminders.sql` | New columns, partial indexes, `regenerate_ics_token` |
| `supabase/tests/ics_reminders.sql` | Rollback SQL test |
| `lib/tick.ts` | Pure: `reminderDue`, `digestTarget`, `bearerOk` |
| `lib/ics.ts` | Pure: `renderIcs`, `IcsEvent` |
| `lib/reminders.ts` | Server: the four tick jobs (service role) |
| `lib/booking-email.ts` | Accept the admin client too |
| `lib/email/templates.ts` | `booking_reminder`, `booking_reminder_2h`, `request_expired`; `renderStudioDigestEmail` |
| `app/api/cron/tick/route.ts`, `app/api/ics/[token]/route.ts` | Route handlers |
| `app/d/[slug]/agenda/page.tsx`, `actions.ts`, `copy-link.tsx` | Calendar link page: copy, open, regenerate |
| `app/d/[slug]/layout.tsx` | Nav entry "Agenda" |

---

### Task 1: Columns, indexes and token regeneration in the database

**Files:**
- Create: `supabase/migrations/20261218090000_v6_ics_reminders.sql`, `supabase/tests/ics_reminders.sql`
- Modify: `lib/database.types.ts`

**Interfaces:**
- Produces:
  - `bookings.reminder_2h_sent_at timestamptz`, `bookings.expiry_notified_at timestamptz`, `studios.digest_sent_on date`.
  - Partial index `bookings_upcoming_2h on bookings (lower(during)) where status = 'confirmed' and reminder_2h_sent_at is null`; partial index `bookings_expired_unnotified on bookings (cancelled_at) where status = 'declined' and expiry_notified_at is null`.
  - `regenerate_ics_token(p_studio uuid) returns uuid` (security definer, `set search_path = ''`, revoked from `public, anon`, granted to `authenticated`): updates the caller's own `studio_members` row with `gen_random_uuid()`, returns the new token; no row → raise `not_allowed` (42501).
  - `due_reminder_candidates(p_now timestamptz, p_limit int) returns table (id uuid, studio_id uuid, during tstzrange, created_at timestamptz, reminder_sent_at timestamptz, reminder_2h_sent_at timestamptz)` (stable, security definer, revoked from `public, anon, authenticated`): confirmed, `guest_email` not null, one of the two stamps null, `lower(during)` in (`p_now`, `p_now + 24 h`], ordered by start, limit `p_limit`. Test case `candidates:2` (the 23 h and 90 min fixtures; a 25 h one and a stamped one are left out).
  - The `status_via_rpc_only` / guard triggers ignore the new booking columns (they only react to status changes; confirm by running the test as `authenticated`).

- [ ] **Step 1: Write the SQL test** (style of `supabase/tests/guest_cancel.sql`: fixtures in the transaction, `concat()` into one RESULT, `raise exception 'RESULT %'`). Header:

```
-- Expected:
--   cols:true/true/true
--   regen:changed other_kept:true outsider:not_allowed
--   staff_stamp_reminder:ok candidates:2
```
`staff_stamp_reminder`: as `authenticated` staff, updating `reminder_2h_sent_at` on a confirmed booking is not blocked by the guard triggers (the column is harmless; the server stamps it with the service role anyway).

- [ ] **Step 2: Run it through the Supabase MCP `execute_sql`.** Expected: error about missing column `reminder_2h_sent_at`.
- [ ] **Step 3: Write the migration** and apply it with `apply_migration` (name `v6_ics_reminders`).
- [ ] **Step 4: Re-run the test.** Expected: `RESULT` equal to the header.
- [ ] **Step 5: Patch `lib/database.types.ts`** (three columns in Row/Insert/Update, `regenerate_ics_token` in Functions). Run `npm run typecheck`: clean.

---

### Task 2: Due-time rules (pure)

**Files:**
- Create: `lib/tick.ts`, `tests/tick.test.ts`

**Interfaces:**
- Produces:
  - `type ReminderKind = "booking_reminder" | "booking_reminder_2h"`
  - `reminderDue(b: { start: Date; createdAt: Date; sent24: boolean; sent2: boolean }, now: Date): { send: ReminderKind | null; stamp24: boolean; stamp2: boolean }`
  - `digestTarget(now: Date, timeZone: string, sentOn: string | null, hour = 18): { today: string; tomorrow: string } | null` (local dates `YYYY-MM-DD`; null when not due)
  - `bearerOk(header: string | null, secret: string): boolean` (timing-safe, false on length mismatch or missing `Bearer `)
  - `const REMINDER_LEADS = { booking_reminder: 24 * 60, booking_reminder_2h: 120 }` (minutes)

- [ ] **Step 1: Write the failing tests** `tests/tick.test.ts`. With `start = 2027-01-10T14:00Z`, `createdAt = 2027-01-07T10:00Z` and nothing sent unless stated, cases (now → expected):
  - `2027-01-09T13:55Z` (24 h 05 min before) → `{ send: null, stamp24: false, stamp2: false }`
  - `2027-01-09T14:00Z` (exactly 24 h) → `{ send: "booking_reminder", stamp24: true, stamp2: false }`
  - `2027-01-10T11:00Z`, sent24 true → `{ send: null, … all false }`
  - `2027-01-10T12:00Z` (exactly 2 h), sent24 true → `{ send: "booking_reminder_2h", stamp24: false, stamp2: true }`
  - catch-up: `2027-01-10T13:00Z`, sent24 false → `{ send: "booking_reminder_2h", stamp24: true, stamp2: true }`
  - booked late: createdAt `2027-01-10T11:00Z`, now `2027-01-10T12:00Z` → `{ send: "booking_reminder_2h", stamp24: true, stamp2: true }`
  - booked very late: createdAt `2027-01-10T13:30Z`, now `13:35Z` → `{ send: null, stamp24: true, stamp2: true }`
  - started: now `2027-01-10T14:00Z` → `{ send: null, stamp24: false, stamp2: false }`
  - both sent → `{ send: null, … false }`

`digestTarget`:
  - `Africa/Abidjan`, now `2027-01-10T17:59Z`, null → `null`; `18:00Z` → `{ today: "2027-01-10", tomorrow: "2027-01-11" }`; sentOn `"2027-01-10"` → `null`; sentOn `"2027-01-09"` at `23:30Z` → today 10.
  - `Europe/Paris` winter `2027-01-10T17:00Z` (18:00 local) → today `2027-01-10`; `16:59Z` → null.
  - DST: `2027-03-27T17:00Z` (18:00 CET) → `{ today: "2027-03-27", tomorrow: "2027-03-28" }`; `2027-03-28T16:00Z` (18:00 CEST) → today `2027-03-28`; `2027-10-30T16:00Z` (18:00 CEST) → today `2027-10-30`; `2027-10-31T17:00Z` (18:00 CET) → today `2027-10-31`, `16:59Z` → null.
  - Local hour `00:30` after a missed evening (Abidjan `2027-01-11T00:30Z`, sentOn `"2027-01-09"`) → `null` (hour < 18: a late digest after midnight would be about "today", not useful).

`bearerOk`: `("Bearer s3cret", "s3cret")` true; `("Bearer s3cre", "s3cret")` false; `("s3cret", "s3cret")` false; `(null, "s3cret")` false.

- [ ] **Step 2: Run** `npx vitest run tests/tick.test.ts`. Expected: FAIL (module not found).
- [ ] **Step 3: Implement `lib/tick.ts`.** `reminderDue`: `left = start − now`; if `left ≤ 0` all false; `want2 = !sent2 && left ≤ 2h && createdAt ≤ start − 2h`; `want24 = !sent24 && left ≤ 24h && left > 2h && createdAt ≤ start − 24h`; `stamp24 = !sent24 && left ≤ 24h && (want24 || left ≤ 2h || createdAt > start − 24h)`; `stamp2 = !sent2 && left ≤ 2h`; `send = want24 ? 24 : want2 ? 2h : null`. Local hour/date via `Intl.DateTimeFormat` with `timeZone` (reuse `localDateOf` from `lib/time.ts`; `addDays` from `lib/format.ts`).
- [ ] **Step 4: Run the tests.** Expected: PASS.

---

### Task 3: Calendar feed renderer (pure)

**Files:**
- Create: `lib/ics.ts`, `tests/ics.test.ts`

**Interfaces:**
- Produces:
  - `type IcsEvent = { uid: string; start: Date; end: Date; summary: string; description: string; url?: string; status: "CONFIRMED" | "TENTATIVE" }`
  - `renderIcs(cal: { name: string; timeZone: string; events: IcsEvent[]; now: Date }): string`
  - `icsEscape(text: string): string`, `foldLine(line: string): string`

- [ ] **Step 1: Write the failing tests** `tests/ics.test.ts`:
  - starts with `BEGIN:VCALENDAR\r\nVERSION:2.0\r\nPRODID:-//studio-booking//FR\r\nCALSCALE:GREGORIAN\r\nMETHOD:PUBLISH\r\n`, contains `X-WR-CALNAME:Demo\, Abidjan` and `X-WR-TIMEZONE:Africa/Abidjan`, ends with `END:VCALENDAR\r\n`; every line ends with `\r\n` (no bare `\n`).
  - one event → `BEGIN:VEVENT`, `UID:b1@studio-booking`, `DTSTAMP:20270110T120000Z`, `DTSTART:20270110T140000Z`, `DTEND:20270110T170000Z`, `STATUS:TENTATIVE`.
  - `icsEscape("a,b;c\\d\ne")` → `"a\\,b\\;c\\\\d\\ne"`.
  - `foldLine` on a 200-char ASCII line → each physical line ≤ 75 octets, continuation lines start with one space, unfolding (`replace(/\r\n /g, "")`) gives the original; on a line of 100 `é` (2 octets each) → no line over 75 octets and no split inside a character (`Buffer.from(part).toString()` round-trips).
  - zero events → valid calendar with no `VEVENT`.
- [ ] **Step 2: Run** `npx vitest run tests/ics.test.ts`. Expected: FAIL.
- [ ] **Step 3: Implement `lib/ics.ts`** (dates as `YYYYMMDDTHHMMSSZ` from `toISOString()`; fold by UTF-8 octets).
- [ ] **Step 4: Run the tests.** Expected: PASS.

---

### Task 4: Emails and the tick route

**Files:**
- Create: `lib/reminders.ts`, `app/api/cron/tick/route.ts`
- Modify: `lib/email/templates.ts`, `lib/email/send.ts` (kind union), `lib/booking-email.ts`, `lib/i18n/fr.ts`, `lib/i18n/en.ts`, `tests/email.test.ts`, `.env.example` (if present; else note in CLAUDE.md)

**Interfaces:**
- Consumes: `reminderDue`, `digestTarget`, `bearerOk` (Task 2); `sendBookingEmail`, `bookingEmailContext`.
- Produces:
  - `EmailKind` gains `"booking_reminder" | "booking_reminder_2h" | "request_expired"`; `sendBookingEmail`'s kind accepts `"studio_digest"`.
  - `renderStudioDigestEmail(d: { studioName: string; dayLabel: string; rows: { time: string; room: string; guest: string; phone: string | null; pending: boolean }[]; dashboardUrl: string }, locale: Locale): RenderedEmail`
  - `bookingEmailContext(supabase: SessionClient | AdminClient, …)` (type widened only).
  - `lib/reminders.ts`: `runReminders(now: Date): Promise<{ reminders24: number; reminders2: number }>`, `runExpiredRequests(now: Date): Promise<number>`, `runDigests(now: Date): Promise<number>`, `runTick(now = new Date())` → all three with `Promise.allSettled`, counts (a rejected job → 0 + `console.error`).
  - Route: `export async function GET(req: Request)` and `POST = GET`; reads `process.env.CRON_SECRET`.

Copy (fr / en), subjects:
  - `booking_reminder`: « Rappel : votre session demain chez {studio} » / "Reminder: your session tomorrow at {studio}"; lead line « Votre session commence dans 24 h. » / "Your session starts in 24 hours." — rows as `booking_confirmed` (room, when, reference) plus the studio `address` row when set.
  - `booking_reminder_2h`: « Votre session commence dans 2 h » / "Your session starts in 2 hours"; same rows.
  - `request_expired`: « Votre demande n'a pas pu être confirmée » / "Your request could not be confirmed"; body « Le studio n'a pas répondu à temps, votre demande est annulée. » + refund line as in `request_declined` (100 % of what was paid, or none).
  - `studio_digest`: « Demain, {n} session(s) — {studio} » / "Tomorrow, {n} session(s) — {studio}"; one row per booking `HH:MM–HH:MM · Room · Name · phone`, `À valider` tag for pending; link « Ouvrir le calendrier » → `dashboardUrl` (`appUrl()/d/<slug>?date=<tomorrow>`).

- [ ] **Step 1: Write failing template tests** in `tests/email.test.ts`: each new kind renders its fr subject and lead line; en subject for `booking_reminder`; the address row appears only when `address` is set; `renderStudioDigestEmail` with two rows (one pending) contains `À valider`, both times, `2 sessions`, and the escaped name `A &amp; B` for guest `A & B`.
- [ ] **Step 2: Run** `npx vitest run tests/email.test.ts`. Expected: FAIL.
- [ ] **Step 3: Implement the templates and i18n strings.** `BookingEmailData` gains optional `address?: string | null`.
- [ ] **Step 4: Run the tests.** Expected: PASS.
- [ ] **Step 5: Implement `lib/reminders.ts`.** Candidate queries (service role, limit 50, ordered by start):
  - reminders: `rpc("due_reminder_candidates", { p_now, p_limit: 50 })` (Task 1; PostgREST can't filter on `lower(during)`); for each, `reminderDue` → send (context via `bookingEmailContext` with the admin client; studio `timezone` read once per studio) → update the stamp columns unless the result is `"failed"`.
  - expired: `status = 'declined'`, `cancel_reason = 'request_expired'`, `expiry_notified_at is null`, `guest_email` not null, `cancelled_at > now − 48 h`; send `request_expired` with the refund line from the booking's `request_expired` refund row; stamp `expiry_notified_at`. Rows older than 48 h are left untouched (never sent).
  - digests: live studios with `contact_email`; `digestTarget(now, timezone, digest_sent_on)`; tomorrow's bookings via `localToUtc(tomorrow, 0, tz)`..`localToUtc(addDays(tomorrow, 1), 0, tz)` overlapping `lower(during)`; send unless empty; stamp `digest_sent_on = today` with `.or("digest_sent_on.is.null,digest_sent_on.lt.<today>")` on the update so two concurrent ticks can't both stamp (send only when the stamp update returned a row: claim first, then send, for the digest only since it has no `email_once` row).
- [ ] **Step 6: Implement the route** (`dynamic` request: read headers first; `Cache-Control: no-store`).
- [ ] **Step 7: Check locally.** Add `CRON_SECRET` to `.env.local` (generate with `node -e "console.log(require('crypto').randomBytes(32).toString('base64url'))"`). On demo-abidjan, room **b002**, create via SQL: one confirmed booking starting in 23 h (created 3 days ago), one starting in 90 min (created 3 h ago), one `declined`/`request_expired` 1 h ago, one 3 days ago. Then:
  - `curl -i http://localhost:3000/api/cron/tick` → 401; with the wrong secret → 401.
  - with the secret → 200 `{"reminders24":1,"reminders2":1,"expired":1,"digests":…}`; server log shows `email skipped … booking_reminder`, `booking_reminder_2h`, `request_expired`; SQL shows the stamps; the 3-day-old row has no `expiry_notified_at`.
  - second call → all reminder/expired counts 0.
  - Delete the fixtures (ask the user to confirm the delete).
- [ ] **Step 8:** `npm run typecheck`, `npm run lint`, `npx vitest run`: clean.

---

### Task 5: Calendar feed route and dashboard "Agenda" page

**Files:**
- Create: `app/api/ics/[token]/route.ts`, `app/d/[slug]/agenda/page.tsx`, `app/d/[slug]/agenda/actions.ts`, `app/d/[slug]/agenda/copy-link.tsx`
- Modify: `app/d/[slug]/layout.tsx` (nav item "Agenda" after "Calendrier"), `lib/i18n/fr.ts`, `lib/i18n/en.ts`

**Interfaces:**
- Consumes: `renderIcs` (Task 3), `regenerate_ics_token` (Task 1), `appUrl()`.
- Produces: `regenerateIcsLink(slug: string): Promise<void>` server action (session client → `rpc("regenerate_ics_token", { p_studio })`, then `redirect(`/d/${slug}/agenda?regenerated=1`)`).

- [ ] **Step 1: Implement the feed route.** `params` awaited; `z.uuid()` on the token; admin client: `studio_members` by `ics_token` → `studios (id, slug, name, timezone)`; bookings in the window with `rooms(name)`; map to `IcsEvent` (status `pending_approval` → `TENTATIVE` + « À valider · » prefix, others `CONFIRMED`; status label from i18n in the studio locale); `renderIcs`. 404 body `Not found` for bad and unknown tokens alike.
- [ ] **Step 2: Implement the page.** Server component (inside `<Suspense>` per cacheComponents) reads the caller's own `ics_token` with the session client (`members_read` allows own row). Shows: title « Agenda », one line « Abonnez votre agenda (Google, Apple, Outlook) à ce lien privé. Il affiche les sessions confirmées et les demandes, avec le nom et le téléphone des clients. », the URL in a read-only `.timecode` field + client `CopyLink` button (« Copier le lien » → « Copié », `navigator.clipboard.writeText`), a « Ouvrir dans l'agenda » link with `webcal://` scheme, and a two-step `<details>` « Régénérer le lien » → « L'ancien lien cessera de fonctionner. » + submit. `?regenerated=1` shows « Nouveau lien créé. »
- [ ] **Step 3: Check in the browser** (signed-in pane, `http://localhost:3000/d/demo-abidjan/agenda`): copy works; open the feed URL in a tab → calendar text with the real 2026-12-21 bookings, `DTSTART:20261221T140000Z`, guest name and phone; regenerate → old URL 404, new URL 200. `curl` the feed and check CRLF (`od -c | head`).
- [ ] **Step 4:** `npm run typecheck`, `npm run lint`, `npx vitest run`: clean.

---

### Task 6: Docs and plan

- [ ] CLAUDE.md: new section "Calendar feed, reminders, digest (week 4C)" (routes, columns, rules above, `CRON_SECRET`, local tick command); Layout block (`api/cron/tick`, `api/ics/[token]`, `/d/[slug]/agenda`, `lib/tick.ts`, `lib/ics.ts`, `lib/reminders.ts`); Pending: schedule `app-tick` (pg_cron + pg_net every 5 min with the Bearer secret, or Vercel Cron) once the URL exists, and `CRON_SECRET` in Vercel.
- [ ] Vault hub (Routes, API, Lib tables), `Email Notifications.md` Quick Reference, `8-Week Plan.md` tick "Reminders and .ics feed (Plan C) + expired-request email".
- [ ] One fresh Opus reviewer over the whole change; fix Important findings with RED→GREEN; mark this plan DONE with the review outcome.

## Decisions confirmed 2026-12-17 (amendments; they override the tasks above where they differ)

- Answers: reminders 24 h **and** 2 h; feed shows guest name + phone; token per member; studio gets a daily digest at 18:00 local (accepted at plan review).
- SQL test header prints booleans as `t` (Postgres output).
- Tick counts include `skipped` sends (no Resend env).
- `CopyLink` selects the URL field when the browser refuses clipboard access (the app's browser pane does).
- Review fix 1: `due_reminder_candidates` returns only rows whose next reminder is due (24 h stamp null within 24 h, or 2 h stamp null within 2 h), so already-reminded bookings don't fill the 50-row batch.
- Review fix 2: reminders count from `confirmed_at` (fallback `created_at`): a request approved 10 h before gets no « demain » reminder right after its confirmation email. `reminderDue` takes `confirmedAt`.
- Minors fixed (follow-up): the 24 h reminder is only sent while ≥ 20 h are left; `request_expired` gives up after 3 failed sends (`expiry_notify_attempts`); a digest bookings-read error gives the day back and logs; digest query capped at 50 studios, oldest `digest_sent_on` first; `icsEscape` handles lone CR and control characters; stamp-update errors are logged. Jobs accept the client as an optional argument for tests (`tests/fake-db.ts`, `tests/reminders.test.ts`).
