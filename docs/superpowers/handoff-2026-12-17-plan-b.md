Project: studio-booking (C:\Users\iskei\CODING\studio-booking). Next.js 16 + Supabase (project mvkwmutuwdlaefspuguq), multi-tenant booking SaaS for recording studios (France + Côte d'Ivoire).

Start by reading, in this order:
1. CLAUDE.md (rules; sections "Requests and cancellations (week 4A)", "Manual deposits (week 3)", "Database guards"; Pending)
2. Vault hub C:\Users\iskei\Claude\Vault\Projects\studio-booking.md (Quick Reference + Recent Sessions)
3. Latest session logs in Vault\Projects\studio-booking\Session-Logs\: 2026-12-17-17-04-week4a-requests-refunds.md, 2026-12-17-17-20-week4a-signed-in-check.md, 2026-12-17-17-26-plan-b-written.md
4. The plan to run: docs/superpowers/plans/2026-12-17-week4b-lookup-guest-cancel.md

State:
- Weeks 1–3 done. Week 4A done and checked signed in on 2026-12-17: staff approve/decline requests and cancel bookings at /d/[slug]/r/[ref] through security-definer RPCs that write the refund row; requests expire on pg_cron `expire-requests` (5 min); refund queue at /d/[slug]/remboursements (mark_refund_done). Staff guard: dashboard users may change a booking status only confirmed → completed (migration v4_staff_status_guard). 138 vitest tests, typecheck and lint clean.
- 8-Week Plan week 4: approve/decline and studio-side cancellations + refund queue ticked; open: guest cancellation (Plan B), booking lookup (Plan B), reminders + .ics (Plan C), gate.
- Plan B (6 tasks) is written and self-reviewed, NOT started. It covers /mes-reservations on the public site: phone → 6-digit email code (lookup_codes, hashed, 10 min, 5 attempts, 3 per hour) → 30-min session (httpOnly cookie `lookup_session`, SHA-256 in lookup_codes.session_hash, bound to the studio) → list of upcoming bookings → guest cancel via `cancel_booking_by_client()` with the tiered refund_rule (SQL authoritative, TS mirror `guestRefund` for the preview), refund reason client_cancel into /remboursements, emails lookup_code / client_cancel_confirmed / client_cancelled.
- Decisions in Plan B still to confirm with me: guest cancelling a not-yet-accepted request → 100%; code emailed to each address on that phone's upcoming bookings (max 3); 0% → no refund row; guests can't cancel unpaid holds; delete-my-data, email "manage booking" link and per-IP limits are out of scope.
- Folder is NOT a git repo: nothing is committed (commit steps are skipped).
- No RESEND_API_KEY / EMAIL_FROM locally: emails are skipped with a log line ("email skipped …").
- demo-abidjan is live, instant mode, manual payment account with a placeholder Wave number; it has real confirmed bookings on 2026-12-21 14:00–21:00 UTC in Studio A (avoid those slots for test data).
- My dev server usually already runs on :3000 (don't start a second one). The browser pane may need me to sign in for dashboard checks; Supabase asks me to confirm deletes (confirmations expire after 10 min).
- Deferred week 4A review minors are listed in CLAUDE.md Pending. supabase/tests/rls_guards.sql prints last_owner_delete:ALLOWED because of fixture drift (demo-abidjan has a real owner), not a regression.

Next:
- Ask me to confirm Plan B's open decisions, then run it inline (superpowers:executing-plans with TDD, one fresh opus reviewer at the end).
- Then Plan C: .ics feed (/api/ics/[token], studio_members.ics_token) and 24 h reminders (app-tick HTTP cron still waits for an app URL); expired-request email.
- Gate: partner takes real paid bookings.

How I work:
- Plan first (superpowers writing-plans), then execute inline with TDD and one fresh reviewer at the end.
- Ask me before scope changes; keep French-first copy; migrations only in supabase/migrations with their RLS/grants.
- When work lands, tick 8-Week Plan.md yourself (the studio-pane mod reads it), and run /compress as the last step.
