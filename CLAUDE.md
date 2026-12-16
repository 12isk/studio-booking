# Studio Booking

Multi-tenant SaaS: each recording studio (France and Côte d'Ivoire) gets its own branded booking site and admin dashboard. Guests book with name, phone, email and pay a deposit (card or mobile money) straight into the studio's own account. Studios pay us a monthly subscription, plus an optional done-for-you setup fee.

## Context & Living Documentation

**Primary context:** This file + Obsidian vault note:
`C:\Users\iskei\Claude\Vault\Projects\studio-booking.md`

Graph hub links to per-service notes in `studio-booking/` folder.
**On any feature or architecture change → update both this file and the vault hub.**
Use the vault hub as first recall source — read it before exploring source files.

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
- **Money.** Each studio connects its own Stripe / CinetPay account; the platform never holds client money. All payment code goes through the `PaymentProvider` interface in `lib/payments/`. Webhooks are the source of truth and must be idempotent on the provider reference. A refund that can't be automated returns `manual_required` and shows up as a task in the dashboard.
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
  s/[host]/            public studio site (French paths: /reserver, /r/[ref], /mes-reservations)
  connexion/ auth/     staff sign-in
  d/                   dashboard: /d (studio list), /d/[slug] calendar (day/week), /reservation (manual), /blocages, /tarifs (prices)
  onboarding/ admin/   week 6-7
  api/                 webhooks/{stripe,cinetpay/[accountId]}, cron/tick, ics/[token], availability
lib/
  host.ts tenant.ts theme.ts time.ts slots.ts pricing.ts money.ts
  catalog.ts availability.ts public-booking.ts booking.ts   public booking flow
  dashboard.ts calendar.ts manual.ts format.ts              dashboard
  payments/            provider interface + adapters (week 3: CinetPay, week 5: Stripe)
  supabase/            anon, server (session), browser, admin (service role)
  i18n/                fr.ts (default), en.ts
supabase/migrations/   applied to project mvkwmutuwdlaefspuguq (eu-west-3)
tests/                 vitest unit tests
```

## Next.js 16 notes

- Read `AGENTS.md` and `node_modules/next/dist/docs/` before using a Next API; this version differs from older training data.
- `cacheComponents` is on: request data (cookies, params) must sit inside `<Suspense>`; cached reads use `"use cache"` + `cacheTag` + `cacheLife`.
- Any action that changes what a public studio page shows (settings save, go-live) must call `revalidateTag(hostTag(host), "max")` for each of the studio's hosts, or the page stays stale for a few minutes.
- `npm run typecheck` runs `next typegen` first so `PageProps`/`LayoutProps` route types exist.
- `notFound()` inside a streamed Suspense boundary renders the 404 page with HTTP 200. Fine for now; revisit for SEO when the studio page is built.

## Database guards (migration v1_review_fixes)

Triggers that run only when `current_user = 'authenticated'` (dashboard users). Server code (service role) and security-definer functions are not affected.
- Staff can't move a booking into or out of `hold`/`expired`, can't insert a `hold`, can't change `studio_id`. Payment status changes go through `apply_payment_success()`.
- `occupied` is recomputed on every booking insert/update.
- Owners can't enter or leave `suspended`, or change `country`, `currency`, `went_live_at` (platform admins can).
- Owners can't set `studio_domains.verified_at`; the server sets it after the DNS check.
- A studio always keeps one owner.
- Test: `supabase/tests/rls_guards.sql` (rolls back, prints the outcomes).
- Auth emails use `NEXT_PUBLIC_APP_URL`, never request headers. Keep the Supabase redirect allowlist exact (no wildcards).

## Design ("control room", agreed 2026-12-16)

- Refs: PlasmaOne landing (stone canvas, one matte black object) + Efferd dashboard-3 (light sidebar, inset panel).
- Tokens in `app/globals.css`: graphite ramp (`bg`, `surface`, `raised`, `ink`, `ink-2`, `ink-3`, `line`), `stone` for landing/sign-in, one accent `rec` (#d9481c; `rec-ink` #b93d14 for text).
- Type: DM Sans (400/500), Geist Mono via `.timecode` for times, amounts, references, hosts.
- Signature: `RecDot` (components/logo.tsx) marks only what is live now. Never decoration.
- Moments: landing `SessionPass` object; booking flow `SessionTicket` (components/session-ticket.tsx) with live total and deposit; dashboard day timeline, one row per room, bookings as blocks, plus a day sessions list.
- Studio page shows "Ouvert jusqu'à …" with a RecDot only while open (`openState`), and hours grouped by `groupHours`. Prices always read `price / duration`.
- Icons: lucide 16px, stroke 1.5, ink-2/ink-3. Radius: controls 8, cards 12, panels 16. Easing `ease-studio`, 150ms.
- Studio public pages use the studio's `--brand` only as a small accent, never as a surface.

## Booking flow (week 2)

- `/s/[host]/reserver` is server-rendered from URL params (offering, room, minutes, date, start); only the details form is a client component.
- `createHold` (server action) plans the hold with `planHold` (pure, tested), then inserts with the admin client. Needs `SUPABASE_SECRET_KEY`; without it the form shows "unavailable".
- Hold limit per guest (phone or email): 1 active hold, 4 online bookings per hour (`holdLimitReached`).
- `guest_email` is nullable (manual bookings); online bookings still require it (Zod). Migration `v2_guest_email_optional`.
- Dashboard writes use the session client, so RLS and the guard triggers apply. Timeline positions use `wallMinutes` (DST-safe).
- Concurrency test: `supabase/tests/concurrency.sh` (20 parallel inserts on one slot, expects 1 success).
- `/d/[slug]/tarifs`: owner edits services (hourly / block / service) and extras; hide instead of delete; a live studio keeps one visible service. Input -> rows in `lib/offerings.ts` (tested). Saves call `revalidateStudioHosts` (lib/studio-cache.ts).
- Open minor items: hours table shows studio-wide hours only; `?studio=` preview doesn't carry into /reserver; `/api/availability` returns `[]` for an unknown offering; no `aria-current` on chips; dashboard copy French-only; date chips show 14 days regardless of horizon.

## Working with me

- Solo developer, 10–15 h/week. Prefer the simplest thing that ships.
- Ask clarifying questions when a requirement is unclear instead of assuming.
- Keep PRs small and focused on one user story.

## Pending

- Decide how Ivorian studios pay deposits without CinetPay (CinetPay needs a registered company): manual deposit flow (recommended), Paystack CI starter account, or Stripe first. Blocks week 3.
- Mix & Master: decide whether it books a room slot (service with a duration) or is a request with no slot.
- Local: clone the repo with git (the current PC folder is a file copy), copy `.env.local`, Node 24 LTS, `npm install`, confirm 69 tests and `/connexion` login (owner of `demo-abidjan`).
- Add `SUPABASE_SECRET_KEY` (local `.env.local` + Vercel) so guest holds work; test a real hold end to end; try `/d/demo-abidjan/tarifs` signed in.
- Partner uses the dashboard as their real calendar for a week (week 2 gate).
- Domain + Vercel + env vars; Supabase Auth Site URL and exact redirect URLs; Resend domain; Stripe platform + Connect.
- Real partner data to replace the seed (AKANMUSIK recording prices are on demo-abidjan since 2026-12-16); 5–8 studio interviews.
- Schedule the pg_cron tick once the app URL exists.
