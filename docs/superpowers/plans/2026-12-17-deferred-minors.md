# Deferred Minors (weeks 2–4B) Implementation Plan — DONE 2026-12-17

> **For agentic workers:** REQUIRED SUB-SKILL: Use superpowers:subagent-driven-development or superpowers:executing-plans to implement this plan task-by-task. Steps use checkbox (`- [ ]`) syntax for tracking.

**Goal:** Clear the deferred review minors listed in CLAUDE.md Pending (week 3, 4A, 4B leftovers, booking-flow open items, `rls_guards` fixture drift, the `generateMetadata` warning).

**Architecture:** One SQL migration for the database-side items (each covered by a case in the existing rollback SQL tests), small pure helpers for the UI/TS items (vitest first), then the pages call the helpers.

**Tech Stack:** Supabase Postgres (plpgsql, pg_cron), Next.js 16, Zod, Vitest. No new dependency.

**Spec:** CLAUDE.md Pending (2026-12-17) + answers of 2026-12-17: English dashboard and per-room hours **out** (stay in Pending); released holds **shown 72 h as « Libéré »**; cross-studio lookup cap **10 per hour per phone**; `request_expired` **mapped to a label on display** (no new column).

## Global Constraints

- Migrations in `supabase/migrations/`, applied with the Supabase MCP to `mvkwmutuwdlaefspuguq`; hand-patch `lib/database.types.ts`. Copy in `fr.ts` and `en.ts`. Not a git repo: no commits.
- Existing rows must satisfy every new constraint (check before adding).

## Review Focus

1. **Delete-my-data racing a brand-new hold**: the hold keeps its name/phone/email. SQL test `forget_race`.
2. **Released hold paid late**: still listed, « Acompte reçu » still works (late-payment path unchanged). Browser check.
3. **11th lookup code across studios in an hour**: refused, same generic answer. SQL test `global_cap`.
4. **Owner saves a malformed refund rule / instructions**: rejected by the database. SQL tests `bad_rule`, `bad_instructions`.
5. **Nav badges** match the lists they point to. Browser check.

## Rulings (items that no longer apply)

- « Date chips show 14 days regardless of horizon »: already `Math.min(14, horizon_days)` in `/reserver`. Drop.
- « No aria-current on chips »: chips are links to the next step and a chosen step collapses into a recap row, so no chip is ever "current". Drop.
- « Dashboard copy French-only » and « hours table shows studio-wide hours only »: features, stay in Pending (user, 2026-12-17).

---

### Task 1: Database minors — migration `v7_deferred_minors` + SQL tests

**Files:** `supabase/migrations/20261218120000_v7_deferred_minors.sql`; tests `supabase/tests/guest_cancel.sql`, `manual_deposits.sql`, `requests_cancellations.sql`, `rls_guards.sql`; `lib/database.types.ts`.

**Interfaces (SQL):**
- `confirm_manual_deposit`: raise `started` (22023) when `lower(during) <= now()`.
- `release_manual_hold`: raise `no_manual_payment` (P0002) when the booking has no `provider = 'manual'` payment.
- `manual_instructions_valid(jsonb) returns boolean` (immutable): array of 1–5 objects, each `method` in the six methods, `number` a string of 3–40 chars after trim, `holder` absent/null or a string ≤ 80. Constraint `manual_needs_instructions` uses it.
- `refund_rule_valid(p jsonb, p_allow_empty boolean) returns boolean` (immutable): `tiers` a non-empty array of objects with numeric `hours_before >= 0` and integer `percent` 0–100. Check `studios.refund_rule` (not empty) and `bookings.refund_rule_snapshot` (`'{}'` or no `tiers` allowed). Makes SQL `refund_percent` and TS `RefundRule` agree: a snapshot either has valid tiers or none.
- `forget_guest`: anonymize only bookings that are not upcoming (`not (status in (hold, pending_approval, confirmed) and upper(during) > now())`), same filter for `payer_phone`; also null `cancel_reason` and the bookings' refunds `manual_reference`; name `'Client supprimé'` or `'Deleted client'` by studio `locale`.
- `issue_lookup_code`: lock on the phone (`hashtext('lookup:' || phone)`); refuse when ≥ 3 for (studio, phone) **or ≥ 10 for the phone across studios** in the last hour.
- pg_cron `purge-webhook-events` daily 03:30 UTC: delete `webhook_events` with `processed_at < now() - interval '90 days'`.

- [ ] Step 1: add the failing cases to the SQL tests (headers updated): `manual_deposits.sql` → `confirm_started:started release_not_manual:no_manual_payment bad_instructions:rejected`; `guest_cancel.sql` → `forget_race:kept forget_cleared:null/null forget_en:Deleted client global_cap:false bad_rule:rejected bad_snapshot:rejected empty_snapshot:ok`; `requests_cancellations.sql` → count only its own fixtures (`expire:2` from `expire_requests()` becomes a count of the test's bookings now declined); `rls_guards.sql` → own fixture studio + owner so `last_owner_delete:last_owner`.
- [ ] Step 2: run each through the MCP; expected RESULT ≠ header on the new cases.
- [ ] Step 3: write and apply the migration (check existing rows first).
- [ ] Step 4: re-run; every RESULT equals its header.

### Task 2: Pure helpers (vitest first)

**Files:** `lib/booking-status.ts`, `lib/refunds.ts`, `lib/deposits.ts`, `lib/requests.ts` (pure part), `lib/email/templates.ts`, `lib/lookup-code.ts`, `lib/host.ts`, i18n, tests.

**Interfaces:**
- `resultTone(key: string): "ok" | "error"` — error for `not_allowed, not_pending, not_confirmed, started, failed, invalid, not_hold, no_manual_payment, bad_method, has_upcoming, refund_open`.
- `cancelReasonLabel(reason: string | null, t): string | null` — `'request_expired'` → `t.reasonExpired` (« Demande expirée (pas de réponse à temps) » / "Request expired (no answer in time)"), else the text.
- `refundAmountLabel(r: { amount_minor; status; reason }) : "kept" | "amount"` — `kept` for a 0-amount refund (shows « Acompte conservé (0 %) »).
- `toPendingDeposit` row gains `payment_status`; `PendingDeposit.released = payment_status === 'failed'` (and `expired` true).
- `openRequests(rows, now)` — drops requests whose session started.
- `renderEmail("booking_confirmed")` with `depositMinor === 0` → intro « Votre session est confirmée. » (no « Acompte reçu »), no balance line change.
- Remove `sameHash` (+ its test).
- `previewStudio(host, searchStudio, cookieStudio, pathname, root): { slug: string; setCookie: boolean } | null` in `lib/host.ts` — on `*.vercel.app` only: `?studio=<slug>` wins and sets the cookie, else the `preview_studio` cookie applies to non-app paths (not `/d`, `/connexion`, `/auth`, `/api`, `/onboarding`, `/admin`); `?studio=off` clears. `studioHostFromRequest(host, cookieStudio, root)` returns `<slug>.<root>` on previews so server actions and `/api/availability` resolve the studio.

- [ ] Step 1: tests for each (RED), Step 2: implement (GREEN).

### Task 3: Wire the pages

- `/d/[slug]/r/[ref]`: `cancelReasonLabel`, `resultTone` icon (`CircleAlert` for errors), refund row « Acompte conservé (0 %) », invalid reason → `?result=invalid` with a message; refund amount reads `.order(created_at desc).limit(1)`; same in `mes-reservations/actions.ts` and `lib/reminders.ts`.
- `/acomptes`, `/remboursements`, `/paiement`: `resultTone` icon; `/acomptes` lists released holds 72 h with a « Libéré » tag (payments `failed` included); confirm action maps `started`.
- `/remboursements`: « Remboursement effectué » becomes a two-step `<details>`.
- Calendar strip uses `openRequests`.
- Nav badges: head counts (`count: "exact", head: true`): requests = `pending_approval` with `request_expires_at` null or > now; deposits = manual payments `pending`; refunds = `manual_required|failed`.
- `proxy.ts` uses `previewStudio`; `reserver/actions.ts`, `mes-reservations/actions.ts`, `api/availability` use `studioHostFromRequest`.
- `/s/[host]/page.tsx`: `DynamicMarker` (Suspense + `connection()`) per the Next 16 `generateMetadata` docs.

- [ ] typecheck, lint, vitest; browser: booking page (expired reason label, error icon), `/acomptes` released row, `/remboursements` two-step, badges, studio page renders.

### Task 4: Docs and review

- [ ] CLAUDE.md Pending: remove fixed minors, keep features; note new constraints and the purge job. One fresh Opus reviewer; fix Important with RED→GREEN.

## Outcome (2026-12-17)

- Done as planned; 211 tests, the 4 SQL tests match their headers, browser checks on /acomptes, /r/[ref], /remboursements.
- Ruling: `forget_guest` race has no SQL test (one transaction can't run two requests); covered by the update's own "over" filter.
- Ruling: `/api/availability` 404 for unknown offering/room (week 2 item) fixed too.
- Review (fresh Opus): no Critical. Important fixed: a deposit seen after the session started was refused, leaving the guest's money unrecorded → migration `v7_late_started_deposit` records it and queues a `late_payment` refund (SQL RED→GREEN `confirm_started:refund_late_started`). The second Important (button on started holds) is resolved by the same fix.
- Deferred minors: `?studio=` on app paths; badge count without time bound; global code cap can block a phone; stale preview tab.
