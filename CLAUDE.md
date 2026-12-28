# Studio Booking

Multi-tenant SaaS: each recording studio (France and Côte d'Ivoire) gets its own branded booking site and admin dashboard. Guests book with name, phone, email and pay a deposit (card or mobile money) straight into the studio's own account. Studios pay us a monthly subscription, plus an optional done-for-you setup fee.

## Context & Living Documentation

**Primary context:** This file + Obsidian vault note:
`C:\Users\iskei\Claude\Vault\Projects\studio-booking.md`

Graph canvas: `C:\Users\iskei\Claude\Vault\Projects\studio-booking.canvas`
Query view: `C:\Users\iskei\Claude\Vault\Projects\studio-booking.base`

Graph hub links to per-service notes in `studio-booking/` folder.
**On any feature or architecture change → update both this file and the vault hub.**
Use the vault hub as first recall source — read it before exploring source files.
Load only `## Quick Reference` from sub-notes unless you need the full detail.

PRD (source of truth for scope): https://claude.ai/artifact/9fwXMhCTwDARwdjZ62DggA

## Stack

- Next.js (App Router, TypeScript strict), Tailwind
- Supabase: Postgres, Auth, RLS, Storage, cron / Edge Functions
- Vercel (wildcard subdomains `*.platform.tld`, optional custom domains)
- Payments: Stripe Connect (France, EUR) and CinetPay (Côte d'Ivoire, XOF: Wave, Orange Money, MTN, Moov, cards)
- Email: Resend
- Do not add a new service or dependency without a clear reason written in the PR.

## Architecture rules

- **One app, many tenants.** A studio is resolved from the host in `proxy.ts` (Next.js 16 name for middleware) and `lib/tenant.ts`. Never fork code per studio; per-studio differences live in `studios` settings (theme, rules, prices).
- **Tenant isolation.** Every table has `studio_id`. RLS on every table. Guest actions (booking, lookup) go through server route handlers using the service client, never direct client inserts.
- **No double bookings.** Enforced in Postgres by `no_double_booking`, an exclusion constraint on `(room_id, occupied)` for statuses `hold`, `pending_approval`, `confirmed` (`occupied` = during + buffer, set by trigger). App checks are a UX nicety, not the guarantee. A booking is `hold` for 10 minutes during payment. Only `apply_payment_success()` moves a booking out of `hold`.
- **Time.** Store `timestamptz` in UTC. Convert to the studio's time zone (Europe/Paris with DST, Africa/Abidjan) only at the edges. Test DST changes (last Sunday of March and October).
- **Money.** Each studio connects its own Stripe / CinetPay account; the platform never holds client money. All payment code goes through the `PaymentProvider` interface in `lib/payments/`. Webhooks are the source of truth and must be idempotent on the provider reference. A refund that can't be automated returns `manual_required` and shows up as a task in the dashboard. Providers: `manual` (week 3), `stripe` (week 5: direct charges, hosted Checkout, card only), `cinetpay` (not built; `providerFor` throws `provider_not_implemented`). Card refunds are asked for in SQL and sent by the tick, never through `provider.refund()`. An account made with the other kind of key (test/live) is ignored, and a test key never replaces a live account (`stripe_livemode`).
- **Amounts.** Store integer minor units plus currency. XOF has no minor unit.
- **Per-studio rules.** Booking mode (request or instant), deposit %, refund rule and pricing type (hourly, block, per service) are settings, never hardcoded.

## V1 scope (do not expand without asking)

In: self-serve onboarding wizard, rooms/services/pricing, availability, guest booking + deposit, request/instant modes, cancellations with refund rules, email notifications, booking lookup (phone number + one-time code sent by email), dashboard calendar, manual bookings, .ics feed, platform admin, studio subscriptions.

Out: per-booking platform fee, SMS/WhatsApp, two-way Google Calendar sync, client accounts, full upfront payment, invoicing, multi-location, engineer scheduling.

## Conventions

- UI copy in French first, English second (i18n from day one, no hardcoded strings).
- Mobile-first public pages; booking page loads in under 2 s on a slow mobile connection.
- Collect only name, phone, email from guests. GDPR (France) and Ivorian law 2013-450 apply: privacy notice and delete-my-data path.
- Server Components by default; client components only for interactive pieces (slot picker, calendar).
- Validate all inputs with Zod at route boundaries.
- Database changes only through Supabase migrations in `supabase/migrations/`, each with its RLS policies.
- Secrets in env vars only; studio payment credentials encrypted at rest.

## Layout

```
proxy.ts               host -> /s/[host] rewrite, session refresh on app host
app/
  s/[host]/            public studio site (French paths: /reserver, /reserver/retour after Stripe, /mes-reservations)
  connexion/ auth/     staff sign-in, password reset
  d/                   dashboard: /d (studio list), /d/[slug] calendar (day/week), /reservation (manual), /blocages, /tarifs (prices), /acomptes (deposits), /paiement (owner), /abonnement (what the owner pays us; `retour` after Stripe), /r/[ref] (booking: approve/decline/cancel), /remboursements (refund queue), /agenda (.ics link)
  onboarding/          self-serve wizard (week 6)
  admin/               platform admin: (panel)/ = studio list, /studios/[slug] (suspend, reopen, log), /codes (invitations), /securite (passkeys); /verification (phone code)
  api/                 availability, cron/tick (built), ics/[token] (built), webhooks/stripe (built, studios' accounts), webhooks/stripe-billing (built, our own account), webhooks/cinetpay/[accountId] (later)
lib/
  host.ts tenant.ts theme.ts time.ts slots.ts pricing.ts money.ts
  catalog.ts availability.ts public-booking.ts booking.ts   public booking flow
  lookup.ts lookup-code.ts guest-refund.ts                  guest lookup, guest cancel, refund rule
  dashboard.ts calendar.ts manual.ts format.ts              dashboard
  admin.ts admin-rules.ts passkeys.ts                       platform admin: requireAdmin(), pure rules
  billing-rules.ts billing.ts billing-jobs.ts billing-mail.ts  subscriptions: pure rules, reads, tick job, emails
  tick.ts reminders.ts ics.ts                               cron tick rules + jobs, calendar feed
  payments/            provider interface, manual, stripe (checkout), settle (paid checkout -> booking + emails), stripe-account (Connect), stripe-jobs (tick), stripe-webhook (shared by both webhooks), stripe-billing (subscriptions); CinetPay when a partner has a company
  email/               parts.ts (ticket, card, button: the look) + templates.ts (what each email says, pure) + Resend sender
  deposits.ts pending-deposits.ts                           manual deposits queue
  contact.ts wave/     landing page: contact links; palettes, movement rules (pure), WebGL engine
  supabase/            anon, server (session), browser, admin (service role)
  i18n/                fr.ts (default), en.ts
supabase/migrations/   applied to project mvkwmutuwdlaefspuguq (eu-west-3)
supabase/load/         load tests: throwaway database, query timings (README there); app side in scripts/load-*.mjs. Never against live
tests/                 vitest unit tests
```

## Next.js 16 notes

- Read `AGENTS.md` and `node_modules/next/dist/docs/` before using a Next API; this version differs from older training data.
- `cacheComponents` is on: request data (cookies, params) must sit inside `<Suspense>`; cached reads use `"use cache"` + `cacheTag` + `cacheLife`.
- Any action that changes what a public studio page shows (settings save, go-live) must call `revalidateTag(hostTag(host), "max")` for each of the studio's hosts, or the page stays stale for a few minutes.
- Public reads keep `cacheLife("minutes")`: a save clears a tag only on the server instance that ran it, so the one minute limits how long the others show an old price.
- Functions run in Paris (`vercel.json`, `cdg1`), next to the database. Never remove it: the default is Washington.
- `npm run typecheck` runs `next typegen` first so `PageProps`/`LayoutProps` route types exist.
- `notFound()` inside a streamed Suspense boundary renders the 404 page with HTTP 200. Studio sites always do (Next adds `noindex`); unknown addresses on the app answer a real 404.

## Database guards (migration v1_review_fixes)

Triggers that run only when `current_user = 'authenticated'` (dashboard users). Server code (service role) and security-definer functions are not affected.
- Staff can't move a booking into or out of `hold`/`expired`, can't insert a `hold`, can't change `studio_id`. Payment status changes go through `apply_payment_success()`.
- `occupied` is set when a booking is made or moved (`during`, `room_id`), with the buffer of that moment; other updates keep it, whatever the caller sends (`v10_buffer_snapshot`).
- Owners can't enter or leave `suspended`, or change `country`, `currency`, `went_live_at` (platform admins can).
- Owners can't set `studio_domains.verified_at`; the server sets it after the address answers `/api/domain-check` (`lib/domains.ts`). The admin adds and removes domains in `/admin/studios/[slug]` (`admin_add_domain`, `admin_remove_domain`, logged); adding it in Vercel stays by hand. Emails keep the `<slug>` address. Test: `supabase/tests/custom_domains.sql`.
- A studio always keeps one owner.
- Staff can change a booking's status directly only `confirmed` → `completed` (`status_via_rpc_only`, migrations `v4_requests_cancellations` + `v4_staff_status_guard`): approve, decline, cancel go through the RPCs, which write the refund row, and closed bookings can't be reopened.
- Test: `supabase/tests/rls_guards.sql` (rolls back, prints the outcomes).
- Platform admin (`v13_platform_admin`, `v13_passkey_after_code`, `v14_code_confirmed_at`): `is_platform_admin()` needs the `platform_admins` row and a strong session: the phone code (`aal2`), or a passkey, which counts only if every passkey was added after the phone code was confirmed (`platform_admins.code_confirmed_at`, written by `admin_code_confirmed()` after the first accepted code of a phone; never use `mfa_factors.updated_at`, which Supabase moves at every code entry). `is_member`/`is_owner` follow it. Every admin page and action calls `requireAdmin()`. In `getStudioContext`, `asAdmin` means support access; each visit goes to `admin_log`, and no record means no access. Test: `supabase/tests/platform_admin.sql`.
- Subscriptions (`v15_subscriptions`): `subscriptions.current_period_end` = paid up to; everything else is worked out from it (`lib/billing-rules.ts`), never stored. No price = free, never closed. Owners only read; the admin writes through `admin_set_subscription` / `admin_mark_paid` (which takes the date the admin saw, so a double click is refused), the server through `billing_suspend` / `billing_try_reopen` / `billing_card_sync`. Closing needs 14 days late and a warning sent 7 days before for that same date. By card, "paid up to" comes from Stripe's **paid invoices**, never from the subscription's own period, which moves even when the card is refused. Test: `supabase/tests/subscriptions.sql`.
- Suspended studio: the page stays up, online holds are refused (`studio_closed`, trigger `bookings_studio_open`); a payment under way, guest cancels and manual bookings still work. `bookingOpen()` in `lib/tenant.ts` hides the buttons.
- Auth emails use `NEXT_PUBLIC_APP_URL`, never request headers. Keep the Supabase redirect allowlist exact (no wildcards).

## Design (short; full rules in the vault Build Log, "Design")

- "Control room": tokens in `app/globals.css` (graphite ramp, `stone`, one accent `rec` #d9481c / `rec-ink` #b93d14). DM Sans 400/500; Geist Mono `.timecode` for times, amounts, refs, hosts.
- Dark mode (app only: `.app` in the shells; studios' public pages stay light): `lib/app-theme.ts`, colours in `app/globals.css`. In the app use tokens only, never `text-white` or a hex. Main buttons: `brand-fill hover:brand-fill-hover` (the studio's colour or gradient with its text colour, made readable by `brandColors` in `lib/theme.ts`; thin marks use the plain `brand-line`). `bg-ink` goes with `text-on-ink`. Colour changes run through `lib/fade.ts`. `tests/app-theme.test.ts` checks this and the contrast.
- The button that makes a serious decision final (cancel, decline, remove, suspend, release) is red: `dangerBtn` (`components/form-bits.tsx`), `dangerPill` on public pages, tokens `--danger*`. The step before it stays quiet. `tests/final-decisions.test.ts` lists them.
- `RecDot` marks only what is live now. lucide 16px stroke 1.5. Radius 8/12/16. Easing `ease-studio` 150ms.
- Studio pages: stone canvas, the studio's colour (`primary_color`, plus `brand_color_2` and `brand_angle` for a gradient) on buttons, selections and small marks, never a surface. Prices read `price / duration`. Booking buttons are pills.
- Footer: one component, `components/site-footer.tsx`, filled by `lib/footer.ts` (studio pages, legal pages, landing). Picture in the left corner (the studio's first gallery photo or cover, in black and white, else our render), short link columns, the name very large.
- Landing page (`/`): its own look, dark first (`.landing` in `globals.css`, colours only in `lib/wave/palettes.ts`). One WebGL particle wave sits behind the text and turns into each section's shape inside the `data-shape` boxes; always wave, shape, wave. Text never waits for it. Sign-in, sign-up and the app keep stone and graphite.
- 404: `app/not-found.tsx` (scattered grains gather into a rough « 404 », shape 5, with the curved lines running out of its sides; a click scatters it) for the app and unknown studio addresses, with full URLs; `app/s/[host]/not-found.tsx` (the studio's look, no wave) for a live studio, reached through `[...rest]`. Next sends the root 404's client code with every page: load anything heavy there through `components/landing/lazy.tsx`.
- Emails: build from `lib/email/parts.ts`; inboxes remove SVG, `data:` images and masks, and may block images (no fixed image width, meaning never in an image). Guests see the studio, staff see Studio Booking. Look at all of them with `node scripts/email-samples.mjs <folder>`, which also rewrites `docs/supabase-emails/`; `SAMPLE_TO=platform node scripts/email-samples.mjs - --send` sends six [Test] emails to `PLATFORM_EMAIL_ALERT`. Gmail dark mode: it darkens colours but keeps their tint and leaves background images alone, so the page is white under a see-through stone layer and the ticket's gradient is see-through (rgba only); never put an opaque colour in a `background-image`. When an email image file changes, bump its `?v=`.
- Loading: never a blank place that could read as "nothing here". Every `<Suspense>` with data gets a skeleton shaped like its content (`components/skeleton.tsx`, guests: `components/studio-skeletons.tsx`); form buttons are `SubmitButton`, and a link that only changes the search parameters holds a `<LinkWait />` (`components/pending.tsx`), since React shows no fallback there. `tests/loading.test.ts` checks the first two.
- Motion: CSS only (`.rise`, `.rise-in`, `.ticket-in`, `.page-in`) except the studio page and `/reserver` (gsap + lenis) and the dashboard's mobile menu (`components/shell-frame.tsx`, gsap), and the landing page (WebGL wave + lenis). Always dynamic import, off under `prefers-reduced-motion`.

## Build log (moved out 2026-12-18)

Per-week detail (booking flow, manual deposits, requests/cancellations, lookup + guest cancel, .ics + reminders + digest, deferred minors, design) lives in the vault note `C:\Users\iskei\Claude\Vault\Projects\studio-booking\Build Log.md`. Read only the section for the area you touch. Plans: `docs/superpowers/plans/`. SQL tests: `supabase/tests/*.sql` (roll back, print RESULT = the file header).

## Working with me

- Solo developer, 10–15 h/week. Prefer the simplest thing that ships.
- Ask clarifying questions when a requirement is unclear instead of assuming.
- Keep PRs small and focused on one user story.
- Fast loop (2026-12-18): small fixes skip the plan doc (one batch of questions, TDD, done); a written plan only for a week-sized feature; one Opus review per batch, not per piece. Tests ~1 s, typecheck ~4 s: run them often.
- New detail goes to the vault Build Log, not here. Keep this file to rules + Pending.

## Pending

- Load tests, indexes (`v18_load_indexes`) and Paris region live 2026-12-28. Numbers: `docs/superpowers/specs/2026-12-28-load-indexes-caching-design.md`. `X-Vercel-Id` on `/api/availability` must read `cdg1::cdg1`. Not load tested through the app: dashboard, sign-in, holds, guest lookup.
- Live 2026-12-18: https://studio.12isk.xyz (Vercel project `studio-booking`, team isksprojs, prj_XeXJ48ENGZePH8FtLMrydATYNy1J, deploys from GitHub main). Cloudflare CNAME `studio` → Vercel, DNS only. `NEXT_PUBLIC_ROOT_DOMAIN=studio.12isk.xyz` (app at the root; studios at `<slug>.studio.12isk.xyz`, one Cloudflare CNAME + Vercel domain each until a wildcard). app-tick verified: 200 with the JSON summary. Partner site live at https://demo-abidjan.studio.12isk.xyz (page, /reserver, /mes-reservations 200 over HTTPS). Resend DNS records exist for `studio.12isk.xyz` (send.studio, resend._domainkey.studio), so `EMAIL_FROM` = `reservations@studio.12isk.xyz`, a bare address: `lib/email/send.ts` sends as `<studio name> <EMAIL_FROM>`, and a value that already has a name gives Resend 422 Invalid `from` (hit 2026-12-18). Supabase Auth URLs set; lookup emails and the code login work live.
- Week 4 gate ticked 2026-12-19 at the user's request. Still open (step 5 of `docs/setup-checklist.md`): real Wave/OM numbers (guests see the demo number today), contact email, first real paid booking. Rehearsed 2026-12-19 with test booking 4C666530, 2 h reminder included; the 24 h one on 95CCD6CF (due 15:30 UTC that day) is still to check in `email_log`. Test bookings 4C666530, 95CCD6CF, 5D665FC1, C3BB6875: delete only once the user confirms.
- Week 5 (Stripe) built, deployed 2026-12-19 and tested in the sandbox on `sandbox-paris` (test studio in the live DB): onboarding, card payment, Back, expiry, 100 % and 50 % refunds. Webhooks tested the same day with `stripe listen` (command in `docs/setup-checklist.md`): a guest who pays and closes the tab is confirmed, refund events arrive, a duplicate event changes nothing. Vercel already has `STRIPE_SECRET_KEY`, `STRIPE_WEBHOOK_SECRET` and `PLATFORM_EMAIL_ALERT`; the sandbox has a webhook endpoint for `https://studio.12isk.xyz/api/webhooks/stripe`. Its secret is not the one `stripe listen` prints: Vercel needs the endpoint's, `.env.local` the CLI's. Before the first live French studio: activate the platform on Stripe, then swap both Vercel keys for live ones (live endpoint, `docs/setup-checklist.md`).
- Week 6 (self-serve onboarding) built and on main 2026-12-20 (plan `docs/superpowers/plans/2026-12-20-week6-onboarding.md`, tasks 1–9): invitation codes to sign up, the wizard (forms reused as settings pages), go-live check, staff invites, setup reminders at 24 h and 72 h. Still open: the live sign-up run (the gate: a second studio sets itself up alone) and cleaning up its test data (ask first); keep or delete `sandbox-paris`.
- Week 7a (platform admin) built and live 2026-12-24 (commit `8911926`; both `v13` migrations applied). Decided: a passkey opens the admin alone, the password still asks for the phone code. The user's account is an admin with a confirmed phone code, and suspend and reopen were tried (2026-12-24). Codes, a dashboard visit and a booking form opened before a suspension were checked too. An ordinary owner gets the 404 (seen by the user; `admin_state()` = `none`). Fixed and live 2026-12-24 (`7cec845`, migration `v14_code_confirmed_at`): entering the phone code switched off every passkey added before it. The two existing passkeys count again. Before the fix (15:21 UTC) a real passkey sign-in on the live site was still asked for the code. Left: one passkey sign-in after the fix, which should open the admin with no code.
- Week 7b (subscriptions, plan `docs/superpowers/plans/2026-12-24-week7b-subscriptions.md`): the admin sets the price in `/admin`; mobile money recorded by hand (live 2026-12-24, `723f1ee`, migration `v15_subscriptions`); card through Stripe Checkout for EUR (tried in the sandbox, live 2026-12-24, `43f3f36`; the billing webhook answers 503 until its secret is on Vercel). No studio has a price yet. Left: `docs/setup-checklist.md` section 8 (`PLATFORM_PAYMENT_NOTE`, Stripe portal, billing webhook), one card payment on `sandbox-paris`, one recorded payment on `test-run-w6`. Reviewed 2026-12-24, 3 findings fixed. Later: the price form should refuse when the date moved since it was opened.
- Live 2026-12-28 (`3add7be`, migration `v17_custom_domains`; still to do: click through the new forms signed in, try one real domain): a second subscription is kept when the alert email isn't sent (Stripe retries); setting a price or recording a payment first closes the owner's open Stripe checkout (`closeCheckout`); page language in `/d/[slug]/studio` (`studios.locale`); custom domains.
- Speed measured live 2026-12-27: about 1.2 s on 4G (target 2 s met), 3 to 4 s on slow 3G (400 kbps). Tried and dropped: inline CSS (main content over 1 s later), Geist Mono without preload (no gain at `/`, later at `/reserver`).
- Legal pages live 2026-12-27 (`3097235`, migration `v16_legal`; design `docs/superpowers/specs/2026-12-27-legal-pages-design.md`). Text in `lib/i18n/legal/`, delays in `lib/legal/retention.ts` (a test compares them with the SQL), pictures in `public/legal/` (our own renders). `/mentions-legales` and `/conditions` on the app stay 404 until `PLATFORM_LEGAL` (`lib/legal/platform.ts`) is filled in: nothing is registered yet. Left: `docs/setup-checklist.md` section 9, and a signed-in look at the « Mentions légales » form and the owner's reminder.
- Live 2026-12-24: contact form, wave parallax, app dark mode, studio colours and gradients, landing scroll fix. Still for the user to check: the signed-in dashboard in dark mode, saving a gradient on `sandbox-paris`, one real contact request reaching the alert inbox.
- New email design live 2026-12-20, with the Gmail dark-mode fixes. Still open: the user pastes the two Supabase emails (`docs/setup-checklist.md` section 3) and tests a reset. Deferred minors: « Demain » is wrong if the tick is down over 1 h; Outlook desktop wave width and button strip; « séance » vs « session » and an English comma splice; late_payment always uses the card sentence.
- Stripe test onboarding: skip the ID check (« Skip for now »); use birth date 01/01/1901 and address `address_full_match`. Real details are refused in test mode.
- Mix & Master books a room slot like any service with a duration (decided 2026-12-18), so nothing to build.
- Partner studio is named « Akan Music » since 2026-12-19 (`studios.name`; the slug and domain stay `demo-abidjan`; `supabase/seed.sql` keeps the old name). It still needs real Wave/OM numbers at `/d/demo-abidjan/paiement` (now the placeholder `+2250700000000`) and a `contact_email` (null): the owner sets it at `/d/demo-abidjan/studio` (field added 2026-12-19; it is shown on the public page).
- Password sign-in confirmed and password reset live 2026-12-19 (`/connexion/mot-de-passe-oublie` → `/connexion/nouveau-mot-de-passe`). Email links open only in the browser that asked for them and work once. Localhost is not in Supabase's redirect URLs, so on :3000 sign in with the password.
- Small ideas, not started: `send.ts` accepts an `EMAIL_FROM` that already has a name; the lookup page says when a newer code was sent.
- Real partner data to replace the seed (AKANMUSIK prices are on demo-abidjan); 5–8 studio interviews.
- Work in the clone `C:\Users\iskei\CODING\studio-booking-git` (a push to main deploys). Set up 2026-12-19; the dev server on :3000 runs from it. The old `studio-booking` folder is a stale copy.
- Loading states (branch `2026-12-28-loading-states`, built and checked locally on fake data 2026-12-28): not live yet, waits for the user's yes.
- Confirm in the dev terminal that the `/s/[host]` blocking-prerender-metadata warning is gone.
- Tick the vault's `8-Week Plan.md` as work lands: the `studio-pane` mod (`C:\Users\iskei\CODING\claude-mods\studio-pane`, installed at user scope) reads it, the hub and this section. Edit the mod there, then `/reload-plugins`.
