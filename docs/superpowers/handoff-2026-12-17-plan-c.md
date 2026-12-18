Project: studio-booking (C:\Users\iskei\CODING\studio-booking). Next.js 16 + Supabase (project mvkwmutuwdlaefspuguq), multi-tenant booking SaaS for recording studios (France + Côte d'Ivoire).

Start by reading, in this order:
1. CLAUDE.md (rules; sections "Booking lookup, guest cancel, delete my data (week 4B)", "Requests and cancellations (week 4A)", "Manual deposits (week 3)", "Database guards"; Pending)
2. Vault hub C:\Users\iskei\Claude\Vault\Projects\studio-booking.md (Quick Reference + Recent Sessions)
3. Latest session log: Vault\Projects\studio-booking\Session-Logs\2026-12-17-18-13-week4b-lookup-guest-cancel.md
4. Plan conventions to copy: docs/superpowers/plans/2026-12-17-week4b-lookup-guest-cancel.md (done; its "Decisions confirmed" section shows how amendments are recorded)

State:
- Weeks 1–3 done. Week 4A (approve/decline, studio cancel, request expiry, /remboursements) and 4B (guest lookup, guest cancel, delete my data) done and checked in the browser on 2026-12-17. 159 vitest tests, typecheck and lint clean; supabase/tests/guest_cancel.sql and requests_cancellations.sql print RESULT equal to their headers.
- 4B in short: /mes-reservations on the studio host → phone (toE164) → 6-digit code emailed to up to 3 addresses on that phone's bookings (issue_lookup_code, advisory lock, 3/hour) → 30-min httpOnly `lookup_session` (SHA-256 in lookup_codes.session_hash, studio-bound) → list → cancel_booking_by_client (pending 100%, confirmed tiered by refund_rule_snapshot, 0% = refund row amount 0 status succeeded) → forget_guest (anonymize; refused while upcoming bookings or open refunds). bookings.guest_phone is nullable now. Migrations v5_guest_cancel + v5_lookup_review_fixes applied.
- 8-Week Plan week 4: everything ticked except "Reminders and .ics feed (Plan C) + expired-request email" and the gate.
- Folder is NOT a git repo: nothing is committed (commit steps are skipped). All of weeks 2–4 is uncommitted.
- No RESEND_API_KEY / EMAIL_FROM locally: emails are skipped with a log line ("email skipped …"). `sendBookingEmail` accepts bookingId null + idempotencyKey.
- demo-abidjan is live, instant mode, manual payment account with a placeholder Wave number; real confirmed bookings on 2026-12-21 14:00–21:00 UTC in Studio A (room b001). Use room b002 for test data. Test data from 4B is deleted.
- My dev server usually already runs on :3000 (don't start a second one). Public site: http://demo-abidjan.localhost:3000. The browser pane is signed in for the dashboard (http://localhost:3000/d/demo-abidjan). Supabase asks me to confirm deletes.
- Deferred review minors (4A and 4B) are listed in CLAUDE.md Pending. supabase/tests/rls_guards.sql prints last_owner_delete:ALLOWED because of fixture drift, not a regression.

Plan C (to write, not started). What already exists:
- studio_members.ics_token (uuid, unique, default gen_random_uuid()) — per member, from v1_tables.
- bookings.reminder_sent_at + partial index bookings_upcoming (lower(during)) where status = 'confirmed' and reminder_sent_at is null.
- No app/api/ics or app/api/cron routes yet; only app/api/availability.
- pg_cron already runs expire-holds (1 min) and expire-requests (5 min) in plain SQL. An HTTP `app-tick` job needs the deployed app URL (not there yet).
Scope to plan:
- .ics feed: /api/ics/[token] (route handler, service role, token → member → studio; confirmed + pending bookings, studio TZ, stable UIDs, no guest PII beyond what staff already see? decide with me), a "copy calendar link" + "regenerate" on the dashboard.
- 24 h reminder email to guests (kind booking_reminder, dedupe via email_log + reminder_sent_at), driven by /api/cron/tick with a CRON_SECRET; until the app URL exists, test the route locally.
- Email to the guest when a request expires (expire_requests declines it today with no email; needs the tick to pick up rows declined with cancel_reason 'request_expired' and not yet emailed).
- Questions to ask me before writing: reminder timing (24 h only, or also 2 h?), whether the .ics shows guest names/phones, per-member vs per-studio token, whether reminders also go to the studio.

Next:
- Write Plan C (superpowers:writing-plans), ask me the open questions above, then run it inline (superpowers:executing-plans with TDD, one fresh opus reviewer at the end).
- Then the gate: partner takes real paid bookings (needs Resend env, partner's real Wave/Orange numbers at /d/demo-abidjan/paiement, contact_email, domain + Vercel).

How I work:
- Plan first (superpowers writing-plans), then execute inline with TDD and one fresh reviewer at the end.
- Ask me before scope changes; keep French-first copy (fr.ts + en.ts); migrations only in supabase/migrations with their RLS/grants, applied with the Supabase MCP, then hand-patch lib/database.types.ts.
- When work lands, tick 8-Week Plan.md yourself (the studio-pane mod reads it), and run /compress as the last step.
