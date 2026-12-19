# Week 6: Self-Serve Onboarding, Settings Pages, Team Invites Implementation Plan

> **For agentic workers:** REQUIRED SUB-SKILL: Use superpowers:executing-plans to implement this plan task-by-task (native execution, then one fresh Opus review of the whole branch; fix its Important findings). Steps use checkbox (`- [ ]`) syntax for tracking.

**Goal:** Someone holding an invitation code creates an account, sets up a studio in 8 steps, puts it online and invites staff, without help.

**Architecture:** Accounts are created only by our server, after the person opens a link we emailed (through Resend, not Supabase Auth). One `invitations` table serves both sign-up and staff invites. The wizard lives at `/onboarding/[slug]/[etape]` on the app host; its forms are the same components and server actions as the dashboard's settings pages. Writes go through the owner's session and RLS. Creating a studio, replacing the opening hours and accepting an invitation are SQL functions, so each is all or nothing.

**Tech Stack:** Next.js 16 server actions, Supabase Postgres + Auth admin API, Zod 4, Vitest, Resend. No new dependency.

**Spec:** PRD user story 3 and "Studio onboarding" (https://claude.ai/artifact/9fwXMhCTwDARwdjZ62DggA), technical plan section 4 and "Studios abandoning setup" (https://claude.ai/artifact/9y94cBLMsBWrEx9sL7ajNs), vault `studio-booking/8-Week Plan.md` week 6, `CLAUDE.md`, and the decisions below. The two artifacts are Claude Docs: read them with the Claude Docs connector.

## Decisions

Chosen by the user, 2026-12-20:
1. **Invitation code to sign up.** One code = one studio. The user makes codes in the Supabase SQL editor until the week 7 admin exists.
2. **The wizard's forms are also settings pages** in the dashboard (rooms, hours, rules, logo and colour).
3. **Two reminder emails** for an unfinished setup: 24 h and 72 h after the last step.

Set by this plan, from the technical plan or the code (tell the user if one proves wrong):
4. `*.studio.12isk.xyz` becomes a wildcard on Vercel, with DNS staying at Cloudflare (Task 0). No per-studio DNS step, no Vercel token in the app.
5. Booking mode starts as `instant` in Côte d'Ivoire (fewer mobile money refunds to do by hand) and `request` in France. The owner can change it.
6. One colour, not two: `accent_color` is used nowhere on the public pages.
7. The slug can change until the first go-live, never after (guests hold links). The country can't change once the studio is created (existing guard).
8. No billing step: subscriptions are week 7. Going live is free until then.

## Global Constraints

- **The database is live** and shared by localhost and production. Never touch `demo-abidjan` rows. Test on studios created through the wizard, named `test-…`, and on `sandbox-paris`. Ask before deleting anything and before every push (a push to `main` deploys).
- Never print secrets, codes or invitation links that reach a real person. Tokens are 32 random bytes, stored only as a SHA-256 hash.
- Every new table: RLS on. `signup_codes` and `invitations` have **no** policies and no grants to `anon` / `authenticated`; only server code and SQL functions read them.
- Copy in `lib/i18n/fr.ts` first, then `en.ts`. Test emails go to `delivered@resend.dev` (with `+label` for several people).
- Steps, in order: `studio`, `image`, `salles`, `tarifs`, `horaires`, `regles`, `paiements`, `lancer`.
- Prefilled values: hours 10:00–22:00 every day, deposit 30 %, refund 100 % from 48 h, 50 % from 24 h, request expiry 24 h, buffer 0, lead time 2 h, horizon 60 days.
- Slug rule: `^[a-z0-9][a-z0-9-]{1,38}[a-z0-9]$`, not in: `www app api admin mail email send resend smtp ftp ns1 ns2 cname blog help aide support status demo test staging dev docs assets static cdn auth login connexion inscription onboarding paiement studio studios`.
- Logo: resized in the browser to fit 256×256, WebP, stored at `branding/<studio_id>/logo-<key>.webp`.
- Design: "control room" rules in `CLAUDE.md`. Wizard usable at 375 px, touch targets 44 px. Forms work without animation.
- Migrations in `supabase/migrations/`, with grants, applied with the Supabase MCP to `mvkwmutuwdlaefspuguq`; then hand-patch `lib/database.types.ts`. SQL tests roll back and print RESULT.
- Out of scope: `/admin`, subscriptions, custom domains, extra opening hours per room or two windows a day, legal pages, deleting a studio.

## Review Focus

1. **The emailed link is opened in another browser, or by a mail scanner:** it must still work, so opening the page changes nothing; only submitting the form accepts. Test: Task 2.
2. **The invited email already has an account:** the link never changes its password. The person signs in and accepts. Test: Task 2.
3. **The studio page was visited before going live:** the 404 is cached and `revalidateTag(…, "max")` would serve it once more. The owner must see the live page on the first click. Test: Task 7 browser check.
4. **The owner hides a room that has upcoming bookings:** the calendar shows only active rooms, so those bookings would vanish. Refused, with the reason. Test: Task 1 SQL.
5. **Two people pick the same slug, or « Continuer » is pressed twice:** one studio each, a clear message for the second, and the code isn't burnt by a failed try. Test: Task 1 SQL.

## File Structure

| File | Responsibility |
|---|---|
| `supabase/migrations/20261220100000_v10_onboarding.sql`, `supabase/tests/onboarding.sql` (new) | Tables, functions, guards |
| `lib/invitations.ts` (new) | Tokens, sending and accepting invitations |
| `lib/email/deliver.ts` (new) | The raw Resend call, taken out of `send.ts` |
| `app/inscription/`, `app/invitation/[token]/` (new) | Ask for the link; set a password or accept |
| `lib/onboarding.ts` (new) | Pure step order and go-live checklist |
| `lib/studio-settings.ts` (new) | Pure Zod inputs: identity, branding, room, hours, rules |
| `app/onboarding/page.tsx`, `app/onboarding/[slug]/[etape]/` (new) | Create a studio; the wizard |
| `app/d/[slug]/{salles,horaires,regles,equipe}/` (new) | Settings pages; each holds the form and action the wizard reuses |
| `components/studio-home.tsx` (new) | Public page body, shared with the draft preview |
| `lib/onboarding-reminders.ts` (new) | Tick job |

---

### Task 0: Outside settings (user steps, about 20 minutes)

Claude guides; the user clicks and pastes. Nothing here blocks Tasks 1–6 on localhost, but Task 10 needs it.

- [ ] **Step 1: Wildcard domain.** In Vercel, project `studio-booking` → Settings → Domains: add `*.studio.12isk.xyz`. Then Team → Domains → `12isk.xyz` → DNS Records → « Set up Vercel DNS », keeping the Cloudflare nameservers.
- [ ] **Step 2: Cloudflare**, zone `12isk.xyz`, all DNS only (grey cloud): two `NS` records named `_acme-challenge.studio` with values `ns1.vercel-dns.com` and `ns2.vercel-dns.com`; one `CNAME` named `*.studio` with the value Vercel shows for the domain. Keep `studio`, `demo-abidjan.studio`, `send.studio` and `resend._domainkey.studio` as they are.
- [ ] **Step 3: Check.** `curl -sI https://nimporte.studio.12isk.xyz` answers over valid HTTPS (404 page expected), `https://demo-abidjan.studio.12isk.xyz` still 200, and a lookup-code email still arrives.
- [ ] **Step 4: Supabase emails.** Supabase's built-in sender delivers only to addresses in the project's team, so password resets would fail for every new owner. Authentication → Emails → SMTP: host `smtp.resend.com`, port `465`, user `resend`, password = a Resend API key the user pastes, sender `reservations@studio.12isk.xyz`, name `Studio Booking`.
- [ ] **Step 5 (after Task 2 is deployed):** Authentication → Sign In / Providers: turn off « Allow new users to sign up ». Only our server creates accounts then.
- [ ] **Step 6:** Write all of it in `docs/setup-checklist.md` as section 7, and replace section 1's « New studio » line. Ask the user to confirm their Vercel plan allows a paid product (Hobby also stops at 50 domains per project; the wildcard counts as one).

### Task 1: Database

**Files:** Create `supabase/migrations/20261220100000_v10_onboarding.sql`, `supabase/tests/onboarding.sql`. Modify `lib/database.types.ts`.

**Produces:**
- `signup_codes(id uuid, code text unique, note text, expires_at timestamptz default now() + 30 days, sends smallint default 0, claimed_by uuid → auth.users, studio_id uuid → studios, created_at)`
- `invitations(id uuid, kind text 'signup'|'member', studio_id uuid null, signup_code_id uuid null, email text lower-case, role member_role null, token_hash text unique, expires_at, accepted_by uuid null, accepted_at null, created_by uuid null, created_at)`; check: `member` needs `studio_id` and `role`, `signup` needs `signup_code_id`
- `studios.onboarding_step_at timestamptz`, `studios.onboarding_reminders smallint not null default 0`; `onboarding_step` default `'studio'` plus a check on the 8 names; check on reserved slugs
- `create_signup_code(p_note text) returns text`: 8 characters from `ABCDEFGHJKMNPQRSTUVWXYZ23456789`, no API role may run it
- `begin_signup(p_code text, p_email text, p_token_hash text) returns text` → `'ok' | 'invalid_code' | 'too_many'` (service role; max 5 links per code; link valid 24 h; codes compared without spaces, dashes or case)
- `accept_invitation(p_token_hash text, p_user uuid) returns jsonb` → `{"kind","slug"}` (service role); raises `invite_invalid`, `invite_expired`, `invite_other_email`, `code_used`; the same user calling twice gets the same answer
- `claim_signup_code(p_code text) returns void` (authenticated): a second studio for an existing account; raises `invalid_code`
- `create_studio(p_name, p_slug, p_country, p_contact_email, p_contact_phone, p_address) returns text` (authenticated): needs a claimed code with no studio yet, locks it; sets currency, time zone and booking mode from the country, the owner row, `onboarding_step = 'image'`, `onboarding_step_at = now()`; raises `no_code`, `slug_taken`, `slug_reserved`
- `set_opening_hours(p_studio uuid, p_hours jsonb) returns void` (authenticated, owner): replaces rows where `room_id is null`; refuses an empty list with `hours_empty`
- `studio_team(p_studio uuid) returns table(user_id uuid, email text, role member_role, created_at timestamptz)` (authenticated, owner)
- Guards: `slug` can't change once `went_live_at` is set (in `studios_owner_guard`); trigger `rooms_hide_guard` raises `room_has_bookings` when an active room with a `hold`, `pending_approval` or `confirmed` booking ending in the future is hidden, and `last_room` when a live studio hides its only one

- [ ] **Step 1: Write `supabase/tests/onboarding.sql`**, same shape as `stripe.sql`, with its own users and studios. Expected RESULT:

```
code:ok lower_and_dashes:ok sixth_send:too_many wrong:invalid_code
accept:signup again:same other_user:code_used other_email:invite_other_email expired:invite_expired
member:staff owner_invited_as_staff:owner
create_ci:XOF/Africa/Abidjan/instant/image create_fr:EUR/Europe/Paris/request/image
second_without_code:no_code taken:slug_taken code_after_taken:still_free reserved:slug_reserved
hours:7 hours_empty:refused hours_by_staff:denied room_hours:kept
hide_booked:room_has_bookings hide_last_live:last_room hide_past_only:ok
slug_draft:changed slug_live:refused
anon_codes:denied owner_reads_invitations:denied team_by_staff:denied
```

- [ ] **Step 2:** Run it through the MCP: fails with `signup_codes does not exist`.
- [ ] **Step 3:** Write the migration, revoking every function from `public, anon, authenticated` before granting it. Existing rows: `demo-abidjan` and `sandbox-paris` keep `onboarding_step = 'paiements'`, `onboarding_step_at` stays null (so they get no reminder).
- [ ] **Step 4:** Apply it, hand-patch `lib/database.types.ts`, run the test: RESULT matches. Run the other files in `supabase/tests/` again: unchanged.
- [ ] **Step 5:** `npm run typecheck`, commit.

### Task 2: Sign-up and invitation links

**Files:** Create `lib/invitations.ts`, `lib/email/deliver.ts`, `app/inscription/{page,form,actions}`, `app/invitation/[token]/{page,form,actions}`, `tests/invitations.test.ts`. Modify `lib/email/{send,templates}.ts`, `app/connexion/{page.tsx,form.tsx,actions.ts}`, `app/page.tsx`, `lib/host.ts` (add `/inscription` and `/invitation` to `APP_PATHS`, with a case in `tests/host.test.ts`), i18n, `tests/email.test.ts`.

**Consumes:** `begin_signup`, `accept_invitation` (Task 1).

**Produces:**
- `deliver(m: { fromName: string; to: string; replyTo?: string | null; content: RenderedEmail; idempotencyKey: string }): Promise<"sent" | "skipped" | "failed">`; `sendBookingEmail` uses it, behaviour unchanged
- `renderLinkEmail(d: { heading: string; subject: string; intro: string; cta: string; url: string; outro: string }): RenderedEmail`
- `newToken(): { token: string; hash: string }`, `hashToken(token: string): string`
- `startSignup(code: string, email: string): Promise<"sent" | "invalid_code" | "too_many" | "failed">`
- `readInvitation(token: string): Promise<{ kind: "signup" | "member"; email: string; studioName: string | null; state: "open" | "expired" | "accepted" } | null>`
- `acceptWithPassword(token: string, password: string): Promise<{ ok: true; email: string; next: string } | { ok: false; error: "account_exists" | "invite_invalid" | "invite_expired" | "code_used" | PasswordError }>`
- `next` after accepting: `/onboarding` for a sign-up, `/d/<slug>` for a member

- [ ] **Step 1: Failing tests** with `tests/fake-db.ts`: the database receives only the hash; `startSignup` sends nothing for a wrong code; `acceptWithPassword` checks the invitation **before** `auth.admin.createUser`, creates with `email_confirm: true` and the invitation's email (never one from the form), and maps `email_exists` to `account_exists` without calling `updateUserById`; an accepted invitation returns `invite_invalid`; `readInvitation` writes nothing; `renderLinkEmail` escapes a studio name containing `<`.
- [ ] **Step 2:** Run them (FAIL), implement, run again (PASS).
- [ ] **Step 3: Pages.** `/inscription`: code and email, then « Regardez vos e-mails ». `/invitation/[token]`: shows the email, read-only, and either the new-password fields (`checkNewPassword`) or, when signed in as that email, one « Accepter » button; signed in as someone else → says so, with « Se déconnecter ». `account_exists` → link to `/connexion?next=/invitation/<token>`. After a new account, sign in with the session client and redirect to `next`.
- [ ] **Step 4:** `/connexion` carries `next` through both sign-in forms, checked with `safeRedirectPath`. Failing test first: `next=//evil.com` goes to `/d`. Landing page: secondary link « Créer mon studio » → `/inscription`.
- [ ] **Step 5: Browser,** on localhost with a code from `create_signup_code('test')` and a link read from a temporary console log (remove it after): new account from a private window; the same link again → « déjà utilisée »; a wrong code. Check 375 px.
- [ ] **Step 6:** Tests, typecheck, lint. Commit.

### Task 3: Step rules and creating the studio

**Files:** Create `lib/onboarding.ts`, `lib/studio-settings.ts`, `app/onboarding/page.tsx`, `app/onboarding/{actions.ts,studio-form.tsx}`, `app/onboarding/[slug]/[etape]/page.tsx`, `app/onboarding/[slug]/layout.tsx`, `tests/onboarding.test.ts`, `tests/studio-settings.test.ts`. Modify `app/d/page.tsx`, `components/studio-table.tsx`, `app/d/[slug]/layout.tsx`, `lib/dashboard.ts` (add `onboarding_step` to the context), i18n.

**Produces:**
- `STEPS` (the 8 names), `type Step`, `isStep(s: string): s is Step`, `nextStep(s: Step): Step | null`
- `furthest(saved: Step, done: Step): Step`: the step to resume at; going back to fix something never moves it backwards
- `type Setup = { rooms: number; offerings: number; hours: number; payments: boolean }`; `missingFor(setup: Setup): Step[]` (subset of `salles`, `tarifs`, `horaires`, `paiements`)
- `StudioIdentity` (Zod): `name` 2–80, `slug`, `country` `FR|CI`, `contactEmail` required, `contactPhone` optional, through `toE164` from `lib/booking.ts` (export it), `address` ≤ 200; `suggestSlug(name: string): string`; `RESERVED_SLUGS`
- `completeStep(slug: string, step: Step): Promise<void>` (server action helper, owner only): refuses `salles`, `tarifs` and `horaires` while they are in `missingFor` (`paiements` may be skipped; only going live needs it), saves `furthest(...)` and `onboarding_step_at`, redirects to the next step

- [ ] **Step 1: Failing tests.** `furthest("regles", "image")` → `regles`; `furthest("image", "image")` → `salles`; `missingFor` with nothing set → all four; `suggestSlug("Studio Éléphant & Fils")` → `studio-elephant-fils`; `suggestSlug("A")` → `studio-a`; `suggestSlug("Admin")` → `studio-admin`; a slug with capitals is lower-cased; `RESERVED_SLUGS` equals the list in the migration (the test reads the SQL file).
- [ ] **Step 2:** Run (FAIL), implement, run (PASS).
- [ ] **Step 3: `/onboarding`.** Signed out → `/connexion?next=/onboarding`. Unfinished studio and no free code → redirect to its step. No free code and no draft → a field to enter a code (`claim_signup_code`). Otherwise the step 1 form: name, address preview `<slug>.<rootDomain>` filled from the name until edited, country (« Ce choix est définitif »), contact details. Errors `slug_taken` and `slug_reserved` sit under the slug field and keep what was typed.
- [ ] **Step 4: Wizard frame** at `/onboarding/[slug]/[etape]`: `1/8` in `.timecode`, step title, « Retour », « Continuer », « Finir plus tard » → `/d`. Steps beyond the saved one redirect to the saved one. Staff, strangers and unknown steps → `notFound()`. A studio that is already live → `/d/[slug]`. Step `studio` edits the same fields, with the country read-only; after a slug change it redirects to the wizard under the new slug.
- [ ] **Step 5:** `/d`: a draft owned by the user opens its wizard step, with « Finir l'installation ». Empty list → link to `/onboarding`. In `/d/[slug]`, a draft shows the same link above the menu.
- [ ] **Step 6:** Browser: create `test-…` in each country, leave at step 2, come back from `/d`. Check 375 px. Tests, typecheck, lint. Commit.

### Task 4: Image and rooms

**Files:** Create `app/d/[slug]/salles/{page,forms,actions}`, `app/d/[slug]/studio/{branding-form.tsx,branding-actions.ts}`, `lib/logo.ts`. Modify `lib/studio-settings.ts`, `app/d/[slug]/studio/page.tsx`, `components/studio-header.tsx` and its callers, `lib/studio-page.ts`, the wizard page, the dashboard menu, i18n, tests.

**Consumes:** `completeStep`, the wizard frame (Task 3); `rooms_hide_guard` (Task 1).

**Produces:**
- `BrandingInput(studioId: string)`: `logoPath` null or `<studioId>/logo-<key>.webp`, `color` `#rrggbb`
- `RoomInput`: `id?`, `name` 2–60, `description` ≤ 240
- `saveBranding(slug, state, form)`, `saveRoom(slug, state, form)`, `toggleRoom(slug, state, form)`
- `fitWithin(w: number, h: number, max: number): { w: number; h: number }`

- [ ] **Step 1: Failing tests:** `fitWithin(1000, 500, 256)` → 256×128; `fitWithin(100, 80, 256)` → unchanged; `BrandingInput` refuses another studio's folder and a `.svg`; `RoomInput` trims and refuses an empty name; `toggleRoom` turns `room_has_bookings` and `last_room` into their messages.
- [ ] **Step 2:** Run (FAIL), implement, run (PASS). Saving a new logo deletes the old file, as `saveStudioPage` does for covers.
- [ ] **Step 3:** The header shows the logo (24 px high, `alt=""`, next to the name) instead of the brand dot when there is one. The form previews header and dot live. Logo and colour are optional in the wizard.
- [ ] **Step 4:** Rooms: list, add, edit, hide or show. Room photos stay on the existing « Page du studio » form.
- [ ] **Step 5:** Browser: upload a 3000 px PNG → stored WebP under 20 KB; hide a room with a future booking on the test studio → refused with the reason. Tests, typecheck, lint. Commit.

### Task 5: Hours and rules

**Files:** Create `app/d/[slug]/horaires/{page,form,actions}`, `app/d/[slug]/regles/{page,form,actions}`. Modify `lib/studio-settings.ts`, the wizard page, the menu, i18n, `tests/studio-settings.test.ts`.

**Consumes:** `set_opening_hours` (Task 1), `completeStep` (Task 3), `RefundRule` and `refundRuleLines` (`lib/guest-refund.ts`).

**Produces:**
- `hoursFromForm(form: FormData): { ok: true; rows: { weekday: number; start_minute: number; end_minute: number }[] } | { ok: false; error: "empty" | "invalid" }`
- `hoursToForm(rows): { days: { weekday: number; open: boolean; start: string; end: string }[]; lossy: boolean }`: `lossy` when a day has two windows
- `RulesInput`: `bookingMode`, `depositPercent` 10–100, `requestExpiryHours` 1–168, `fullHours` 0–720, `partialPercent` 0–100, `partialHours` below `fullHours`
- `ruleFromFields(f): RefundRule`, `fieldsFromRule(rule): { fullHours; partialPercent; partialHours } | null`
- Saved with the hours: `buffer_minutes` 0–240, `lead_time_minutes`, `horizon_days` 1–365

- [ ] **Step 1: Failing tests.** 10:00–22:00 → 600/1320; 20:00–02:00 → 1200/1560 (ends the next day); 00:00–00:00 → 0/1440 (open all day); every day closed → `empty`; rows → form → rows gives the same rows for both cases above. `fieldsFromRule(ruleFromFields(x))` equals `x`; the default rule gives 48/50/24; `partialPercent` 0 → two tiers; a four-tier rule → null.
- [ ] **Step 2:** Run (FAIL), implement, run (PASS).
- [ ] **Step 3:** Hours form: 7 rows, « Copier sur tous les jours », « Se termine le lendemain » shown when it applies. If `lossy`, say the saved hours have a break and that saving replaces them. No rows yet → prefilled 10:00–22:00.
- [ ] **Step 4:** Rules form: shows the rule in words live, with `refundRuleLines`. Hint: changes apply to new bookings only. If `fieldsFromRule` is null, show the current rule in words and the default values below it.
- [ ] **Step 5:** Both actions call `revalidateStudioHosts`. Browser: save a past-midnight day on the test studio and see the right slots in the dashboard calendar. Tests, typecheck, lint. Commit.

### Task 6: Prices and payments in the wizard

**Files:** Modify the wizard page, `app/d/[slug]/tarifs/actions.ts`, `app/d/[slug]/paiement/{actions.ts,stripe/route.ts}`, i18n. Create `tests/stripe-return.test.ts`.

**Consumes:** `OfferingForm`, `AddonForm`, `PaymentForm`, `StripeCard`, `connectState`, `activeAccount` (all existing).

- [ ] **Step 1: Failing test:** the Stripe return route sends the owner of a `draft` studio to `/onboarding/<slug>/paiements`, and of a live one to `/d/<slug>/paiement`, keeping `?stripe=erreur` in both cases.
- [ ] **Step 2:** Run (FAIL), implement, run (PASS).
- [ ] **Step 3:** Step `tarifs` shows the list and the existing forms; three buttons fill the form with a starting point: « À l'heure », « Forfait 4 h », « Prestation ». No price is ever prefilled.
- [ ] **Step 4:** Step `paiements`: France shows the Stripe card first and manual payment under it; Côte d'Ivoire shows manual payment. It can be skipped with « Plus tard », because Stripe's checks can take days; only going live needs it.
- [ ] **Step 5:** The existing actions also revalidate the wizard's path. Browser, sandbox key: connect Stripe from the wizard on a test French studio and land back on step 7. Tests, typecheck, lint. Commit.

### Task 7: Preview and go live

**Files:** Create `components/studio-home.tsx`, `app/onboarding/[slug]/apercu/page.tsx`, `lib/setup.ts`, `app/onboarding/[slug]/go-live.ts`, `tests/go-live.test.ts`. Modify `app/s/[host]/page.tsx`, the wizard page, i18n.

**Consumes:** `missingFor` (Task 3).

**Produces:** `loadSetup(studioId: string): Promise<Setup>` (session client; `payments` is true when `activeAccount(accounts, stripeMode())` finds one); `goLive(slug, state, form): Promise<{ status: "error"; missing?: Step[] }>`, which redirects on success; `<StudioHome>` with the same props `loadCatalog` returns.

- [ ] **Step 1: Failing tests** for `goLive`: something missing → returns it, no update; a Stripe account of the other mode doesn't count; staff refused; `suspended` refused; success updates only `status`; `payments_not_connected` and `setup_incomplete` from the trigger become a message, not a crash.
- [ ] **Step 2:** Run (FAIL), implement, run (PASS).
- [ ] **Step 3:** Move the body of `app/s/[host]/page.tsx` into `components/studio-home.tsx`, no visual change: the text of Akan Music's page must be identical before and after.
- [ ] **Step 4:** Preview: the same component with data read through the owner's session, wrapped in `inert`, under a bar « Aperçu, pas encore en ligne ». Open to owners from step 2 on.
- [ ] **Step 5:** Step `lancer`: a checklist, each missing line linking to its step; the address; « Voir l'aperçu »; « Mettre en ligne ». On success `updateTag(hostTag(host))` for each of the studio's hosts (read `updateTag` in the Next docs first), then a page with the public link, a copy button and the next step: invite your team.
- [ ] **Step 6:** Browser: open the public address of a ready draft (404), go live, open it again → the page shows on the first load. Tests, typecheck, lint, production build. Commit.

### Task 8: Team

**Files:** Create `app/d/[slug]/equipe/{page,forms,actions}`, `tests/team.test.ts`. Modify `lib/invitations.ts`, the menu (owners only), i18n.

**Consumes:** `studio_team` (Task 1), `newToken`, `deliver`, `renderLinkEmail` (Task 2).

**Produces:** `inviteMember(studio: { id: string; name: string }, email: string, role: "owner" | "staff", by: string): Promise<"sent" | "already_member" | "too_many" | "failed">`; actions `invite`, `cancelInvite`, `changeRole`, `removeMember`.

- [ ] **Step 1: Failing tests:** inviting the same email again replaces the pending invitation (the old link dies); a member → `already_member`; more than 10 pending → `too_many`; a failed send deletes the invitation; links last 7 days; every action refuses staff; `cancelInvite` is limited to the owner's studio; `last_owner` becomes « Il faut au moins un propriétaire. »
- [ ] **Step 2:** Run (FAIL), implement, run (PASS). Role changes and removals use the owner's session (RLS `members_owner_write`); invitations use the service client after the owner check.
- [ ] **Step 3:** Page: members (email, role, since), pending invitations with « Renvoyer » and « Annuler », the invite form, one line saying what staff can't do. Removing someone asks for confirmation and says their .ics link stops working. Removing yourself → `/d`.
- [ ] **Step 4:** Browser: invite a second test address as staff, accept in a private window, check that Paiement, Équipe and the settings forms are closed to them. Remove them: `/d/<slug>` gives 404 and their .ics link 404. Tests, typecheck, lint. Commit.

### Task 9: Setup reminders

**Files:** Create `lib/onboarding-reminders.ts`, `tests/onboarding-reminders.test.ts`. Modify `lib/reminders.ts` (`TickResult` gains `setups: number`), `tests/tick-run.test.ts`, `lib/email/templates.ts`, i18n.

**Produces:** `setupReminderDue(s: { stepAt: Date | null; sent: number }, now: Date): boolean`; `runSetupReminders(now: Date, admin?): Promise<number>`.

- [ ] **Step 1: Failing tests.** Due: 23 h 59 → no; 24 h, 0 sent → yes; 24 h, 1 sent → no; 72 h, 1 sent → yes; 2 sent → never; `stepAt` null → never; more than 14 days → never. Job: only `draft` and not `done_for_you`; goes to the owners' account emails; raises the counter first, conditionally on the old value, so two ticks can't both send, and lowers it again if every send failed.
- [ ] **Step 2:** Run (FAIL), implement, add to `runTick` with the other emails (`?only=stripe` skips it), run (PASS).
- [ ] **Step 3:** Copy: subject « Votre page de réservation n'est pas encore en ligne », the step where they stopped, a button to it. The second email adds « Besoin d'un coup de main ? Répondez à cet e-mail », with reply-to `PLATFORM_EMAIL_ALERT` when set.
- [ ] **Step 4:** List the drafts the first live tick would email and show the user before pushing. Tests, typecheck, lint. Commit.

### Task 10: Review, ship, document

- [ ] **Step 1:** `npx vitest run`, typecheck, lint, production build, every file in `supabase/tests/`.
- [ ] **Step 2:** Full run on localhost at 375 px: code → account → 8 steps → live → invite. Time it; the PRD target is under 1 hour for a studio.
- [ ] **Step 3:** One fresh Opus review of the whole branch, with this plan's Review Focus. Fix the Important findings.
- [ ] **Step 4: Ask before pushing.** Save Akan Music's three public pages first and compare their text after the deploy; check that the tick answers 200 and includes `setups`.
- [ ] **Step 5:** With Task 0 done, repeat the run on the live site with a new code. The new studio's address must open over HTTPS without touching DNS. Then the user does Task 0 step 5.
- [ ] **Step 6:** Ask whether to delete the `test-…` studios, their accounts and their logo files.
- [ ] **Step 7:** Tick the vault's `8-Week Plan.md` (wizard, go-live check, staff invites). Update the hub, `Studio Onboarding.md`, `Studio Dashboard.md`, `Email Notifications.md`, `Supabase DB.md`, Build Log and `CLAUDE.md`. Run `/compress` last.

**The week's gate stays the user's:** a second studio sets itself up alone. Make its code with `select create_signup_code('name of the studio');` in the Supabase SQL editor. A French studio also needs the live Stripe keys (`docs/setup-checklist.md`, section 6, step 7), or it can start with manual payment.
