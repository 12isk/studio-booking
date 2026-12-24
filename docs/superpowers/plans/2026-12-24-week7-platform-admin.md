# Week 7a: Platform Admin Implementation Plan

> **For agentic workers:** REQUIRED SUB-SKILL: Use superpowers:executing-plans to implement this plan task-by-task (native execution, then one fresh Opus review of the whole branch; fix its Important findings). Steps use checkbox (`- [ ]`) syntax for tracking.

**Goal:** The platform owner signs in with a passkey, or a password and a phone code, sees every studio and what needs attention, opens any studio's dashboard to help, creates invitation codes, and can close a studio's online booking without stranding its guests.

**Architecture:** `/admin` on the app host. The database decides who is an admin: `is_platform_admin()` starts requiring a strong session (phone app code, or a trusted passkey), so every existing policy and function that already trusts it follows. Admin reads and actions are security-definer functions that check it themselves and write `admin_log`. A suspended studio stays publicly readable, but the database refuses new online bookings for it.

**Tech Stack:** Next.js 16 server actions, Supabase Postgres + Auth (TOTP, passkeys), Zod 4, Vitest. No new dependency.

**Spec:** PRD "Your platform admin" row (https://claude.ai/artifact/9fwXMhCTwDARwdjZ62DggA), technical plan "Platform admin" (https://claude.ai/artifact/9y94cBLMsBWrEx9sL7ajNs), vault `studio-booking/Platform Admin & Billing.md`, `CLAUDE.md`, and the decisions below. The two artifacts are Claude Docs: read them with the Claude Docs connector.

## Decisions

Chosen by the user, 2026-12-24:
1. **Support access:** everything the owner can do, with a permanent banner, and each visit recorded.
2. **Suspension:** the page stays up with booking closed. Guests still find and cancel bookings; the owner still handles existing ones.
3. **Protection:** a passkey alone, or password + phone app code.

Set by this plan (tell the user if one proves wrong):
4. **A passkey opens the admin alone; a password always needs the phone code** (approved by the user 2026-12-24, replacing "the code at every sign-in"). Checked in the Supabase Auth source, v2.200.0, the version the project runs: once an account has a verified phone code, adding or removing a passkey and changing the password all need an `aal2` session (`requirePasskeyManagementAAL`), so a stolen password can't add one. A passkey session itself is only `aal1` with `amr` method `passkey`, so the database reads `amr`. The gap left is a passkey added while the account had no phone code (before set-up, or after a lost phone): if the account has any passkey older than its phone code, passkeys don't count and the code is asked.
5. Admins who aren't members of a studio get the `owner` role there. Where they are members, nothing changes and nothing is logged.
6. A visit is logged at most once an hour per admin and studio.
7. Only a studio that has been online can be suspended. Reopening it goes back through the existing go-live check.
8. An owner of a suspended studio can still add manual bookings. Only online booking closes.
9. Cancelling an unused code expires it and its pending emailed links. Codes are never deleted.
10. "Stuck" = draft, not done-for-you, and no finished step for 3 days. "Overdue refund" = `manual_required` or `failed`, amount > 0, older than 72 h (both from the technical plan).

**Not here, each its own later plan:** subscriptions and their status column, done-for-you setup (`/admin/studios/nouveau`), custom domains, `/admin/webhooks`, deleting a studio, saving contact requests (they stay email-only).

## Global Constraints

- **The database is live** and shared by localhost and production. Never touch `demo-abidjan` rows. Test on `test-…` studios and `sandbox-paris`. Ask before deleting anything and before every push (a push to `main` deploys).
- Never print secrets, codes, TOTP secrets or invitation links. Never make a test account a platform admin: it could read real guests. The user adds their own account.
- New table: RLS on, no policy, no grants to `anon` / `authenticated`. Every new function: `security definer set search_path = ''`, revoked from `public, anon`.
- `studios` columns are readable by anyone while a studio is public: no admin-only data goes there.
- Copy in `lib/i18n/fr.ts` first, then `en.ts`. Admin pages reuse `AppShell`, `PageHeader`, `form-bits`, and the "control room" rules in `CLAUDE.md`. Usable at 375 px, 44 px touch targets, light and dark.
- `cacheComponents` is on: session reads sit inside `<Suspense>`. Read `node_modules/next/dist/docs/` before using a Next API.
- Migrations with grants, applied with the Supabase MCP to `mvkwmutuwdlaefspuguq`; then hand-patch `lib/database.types.ts`. SQL tests roll back and print RESULT.

## Review Focus

1. **A stolen password:** the thief signs in and calls the database directly, without the site. No other studio's rows, no admin function, even when the account has a passkey on file. A passkey added before the phone code opens nothing. Test: Task 1 SQL.
2. **A guest has the slot picker open when the studio is suspended:** pages are cached for minutes, so the database refuses the hold and the guest reads that booking is closed, not a generic error. Tests: Tasks 1 and 4.
3. **A guest is paying when the studio is suspended:** the payment still confirms the booking. Test: Task 1 SQL.
4. **A cancelled code whose email link was already sent:** the link must stop working too. Test: Task 1 SQL.
5. **The phone is lost:** there is a written way back in that doesn't weaken the check. Task 2, setup checklist.

## File Structure

| File | Responsibility |
|---|---|
| `supabase/migrations/20261224200000_v13_platform_admin.sql`, `supabase/tests/platform_admin.sql` (new) | Admin check, log, admin functions, suspension |
| `lib/admin.ts` (new) | `requireAdmin()`, typed reads |
| `lib/admin-rules.ts` (new) | Pure: where to send someone, code status, attention flags |
| `app/admin/layout.tsx`, `page.tsx`, `studios/[slug]/`, `codes/` (new) | The pages |
| `app/admin/verification/`, `app/admin/securite/` (new) | Second factor: set up and enter; passkeys |
| `lib/dashboard.ts`, `app/d/[slug]/layout.tsx`, `app/d/[slug]/agenda/page.tsx`, `app/d/page.tsx` | Admin access to a studio, banner, link to the admin |
| `lib/tenant.ts`, `lib/booking.ts`, `app/s/[host]/page.tsx`, `app/s/[host]/reserver/`, `components/studio-{header,home}.tsx` | Closed booking |

---

### Task 0: User steps (nothing blocks Tasks 1–6)

- [ ] Supabase → Authentication → Multi-factor: App Authenticator (TOTP) enabled.
- [ ] Supabase → Authentication → Passkeys: enabled, Relying Party ID `studio.12isk.xyz`, origin `https://studio.12isk.xyz` only. Changing this ID later makes existing passkeys useless; passkeys can't be tried on localhost with it.
- [ ] After Task 1, in the SQL editor: `insert into public.platform_admins select id from auth.users where email = '<your sign-in email>';`. Set up the phone code right after: until then, whoever has the password could set it up first.

---

### Task 1: Database

**Files:** Create `supabase/migrations/20261224200000_v13_platform_admin.sql`, `supabase/tests/platform_admin.sql`. Modify `lib/database.types.ts`.

**Produces** (all callable by `authenticated`; each raises `not_allowed` / 42501 unless `is_platform_admin()`, except `admin_state`):
- `admin_state() returns text`: `'none'` (not in `platform_admins`), `'needs_code'` (listed, session not strong), `'ok'`.
- `admin_studios() returns table (id uuid, slug text, name text, status studio_status, country text, created_at timestamptz, went_live_at timestamptz, onboarding_step text, onboarding_step_at timestamptz, done_for_you boolean, contact_email text, owner_emails text[], last_booking_at timestamptz, upcoming int, overdue_refunds int)`. `upcoming` = `pending_approval` + `confirmed` starting after now; `last_booking_at` = newest `created_at` not in `hold`/`expired`.
- `admin_log_entries(p_studio uuid) returns table (action text, detail text, admin_email text, created_at timestamptz)`: newest 50.
- `admin_note_visit(p_studio uuid) returns void`
- `admin_suspend_studio(p_studio uuid, p_reason text) returns void`: errors `not_live`, `reason_required`.
- `admin_reopen_studio(p_studio uuid) returns void`: error `not_suspended`, plus the go-live guard's `payments_not_connected`, `setup_incomplete`.
- `admin_create_code(p_note text) returns text`; `admin_cancel_code(p_code uuid) returns void`: error `code_used` if claimed or attached to a studio.
- `admin_codes() returns table (id uuid, code text, note text, created_at timestamptz, expires_at timestamptz, claimed boolean, studio_slug text)`: newest 100.
- Table `admin_log (id uuid, admin_id uuid → auth.users on delete set null, studio_id uuid → studios on delete set null, action text check in ('visit','suspend','reopen','create_code','cancel_code'), detail text, created_at)`, indexed on `(studio_id, created_at desc)`.

- [ ] **Step 1: Write `supabase/tests/platform_admin.sql`** in the style of `onboarding.sql` (own users and studios, ends by raising RESULT). `act_as(u, aal, method)` puts `aal` and `amr` in the claims. Expected header:

```
state:none/needs_code/ok
passkey_alone:ok passkey_reads_other_studio:1 password_with_passkey_on_file:needs_code
passkey_no_phone_code:needs_code passkey_unverified_code:needs_code passkey_older_than_code:needs_code no_amr:needs_code
aal1_reads_other_studio:0 aal1_updates_other:0 aal1_functions:denied stranger_functions:denied
aal1_member_keeps_own_studio:ok aal2_reads_other_studio:1
visit_twice:1_row visit_after_1h:2_rows
suspend_draft:not_live suspend_blank:reason_required suspend_live:suspended owner_reopens:refused
suspended_anon:studio+rooms+offerings+hours visible busy_ranges:0 never_live_suspended_anon:0
online_hold_suspended:studio_closed online_hold_live:ok manual_suspended:ok
hold_then_suspend_then_pay:confirmed guest_cancel_suspended:ok
reopen:live reopen_without_payments:payments_not_connected
code:created_and_logged cancel_free:expired link_after_cancel:invite_expired cancel_claimed:code_used
log_direct_read:denied log_direct_write:denied
```

- [ ] **Step 2: Run it before the migration** with the MCP's `execute_sql`. Expected: fails with `function public.admin_state() does not exist`.
- [ ] **Step 3: Write the migration.**
  - `is_platform_admin()`: the current check, and either `aal` is `aal2`, or `amr` has `passkey`, the account has a verified factor, and none of its passkeys is older than that factor. `is_member` and `is_owner` follow without a change.
  - `studio_is_public(p_studio uuid)`: status `live`, or `suspended` with `went_live_at is not null`. It replaces the condition in `studios_public_read` (inline there, no function call) and in the four catalog `*_public_read` policies. `studio_is_live` stays as it is, so `busy_ranges` returns nothing for a suspended studio. Grant execute to `anon, authenticated`, like `studio_is_live`.
  - Trigger `bookings_studio_open` before insert on `bookings`, `when (new.source = 'online')`: raises `studio_closed` when the studio is suspended (not "unless live": a draft has no public page, and the SQL tests book in drafts); reads it `for share`, so a suspension and a hold can't cross. It applies to the service role too.
  - `admin_cancel_code` sets `expires_at = now()` on the code and on its `invitations` with `accepted_at is null`.
  - `create_signup_code` stays revoked; `admin_create_code` calls it as definer.
- [ ] **Step 4: Apply it, run the new SQL test, then `rls_guards.sql`, `onboarding.sql`, `stripe.sql`, `guest_cancel.sql`, `requests_cancellations.sql`.** Expected: each RESULT equals its file header.
- [ ] **Step 5: Patch `lib/database.types.ts`; `npm run typecheck`.** Expected: 0 errors.
- [ ] **Step 6: Commit** `feat: database rules for the platform admin and suspended studios`.

---

### Task 2: Second factor and the door to `/admin`

**Files:** Create `lib/admin-rules.ts`, `lib/admin.ts`, `app/admin/layout.tsx`, `app/admin/verification/{page,form,actions}.tsx`, `tests/admin-rules.test.ts`. Modify `lib/i18n/{fr,en}.ts`, `docs/setup-checklist.md`.

**Consumes:** `admin_state()`.
**Produces:**
- `adminDoor(signedIn: boolean, state: string): "signin" | "notFound" | "verify" | "open"` (pure; an unknown state is `"notFound"`)
- `requireAdmin(): Promise<{ supabase, userId: string }>`: redirects to `/connexion?next=/admin`, calls `notFound()`, or redirects to `/admin/verification`. **Every admin page and action calls it first**; the layout is not a guard.

- [ ] **Step 1: Failing tests** for `adminDoor`: `(false,"none")` → `signin`; `(true,"none")` → `notFound`; `(true,"needs_code")` → `verify`; `(true,"ok")` → `open`; `(true,"")` → `notFound`.
- [ ] **Step 2: Run `npx vitest run tests/admin-rules.test.ts`.** Expected: FAIL, module not found.
- [ ] **Step 3: Implement both files.** Run again. Expected: PASS.
- [ ] **Step 4: `/admin/verification`.** Signed out → sign in; `none` → 404; `ok` → `/admin`. Otherwise:
  - No verified factor: a button « Configurer mon application ». The action removes unverified leftovers, calls `mfa.enroll({ factorType: "totp" })`, and returns the QR code and the secret as text (same phone, or no camera). Opening the page must not enrol: a refresh would make a new secret.
  - Verified factor: one 6-digit field, `inputMode="numeric"`, `autoComplete="one-time-code"`.
  - Both submit to `verifyCode(factorId, code)`: `/^\d{6}$/` after removing spaces, then `mfa.challengeAndVerify`, then redirect to `/admin`. Wrong code: « Code incorrect. Attendez le suivant et réessayez. »
  - `?next=` (through `safeRedirectPath`) is where to go after; with it, an `ok` session that is only `aal1` (a passkey) gets the code form instead of the redirect, because Supabase asks for `aal2` to manage passkeys.
- [ ] **Step 5: Lost phone, in `docs/setup-checklist.md`:** sign in to the Supabase dashboard, remove the account's factor there, sign in to the app and set up again at once, then remove the old passkeys and add them again (they are older than the new code, so they no longer open the admin alone). Recommend scanning the QR code on two devices. Mention that confirming a code may sign out the account's other sessions.
- [ ] **Step 6: Run tests, lint, typecheck, build in parallel.** Expected: all pass. Commit `feat: second factor for the platform admin`.

---

### Task 3: Studios list, studio detail, codes

**Files:** Create `app/admin/page.tsx`, `app/admin/studios/[slug]/{page,actions}.tsx`, `app/admin/codes/{page,actions}.tsx`, `tests/admin-actions.test.ts`. Modify `lib/admin-rules.ts`, `lib/admin.ts`, `app/admin/layout.tsx`, `app/d/page.tsx`, i18n files.

**Consumes:** Task 1 functions, `requireAdmin()`, `expireStudioHosts(studioId, slug)`.
**Produces:**
- `studioFlags(s: { status: string; doneForYou: boolean; stepAt: Date | null; overdueRefunds: number }, now: Date): ("stuck" | "refunds")[]`
- `codeStatus(c: { claimed: boolean; studioSlug: string | null; expiresAt: Date }, now: Date): "used" | "claimed" | "expired" | "free"` (that order wins)

- [ ] **Step 1: Failing tests.** `studioFlags`: draft with a step 73 h old → `["stuck"]`; 71 h → `[]`; live and 73 h → `[]`; `doneForYou` → `[]`; `stepAt: null` → `[]`; one overdue refund → `["refunds"]`. `codeStatus`: attached to a studio and expired → `used`; claimed and expired → `claimed`; expired → `expired`; otherwise `free`. Actions with a mocked `requireAdmin` that throws: none of the four calls an RPC. Suspend and reopen: `expireStudioHosts` is called on success, not on error.
- [ ] **Step 2: Run them.** Expected: FAIL.
- [ ] **Step 3: Implement the rules and the actions** `suspendStudio(slug, reason)`, `reopenStudio(slug)`, `createCode(note)`, `cancelCode(id)`. Zod at the boundary: reason 3–300 characters, note 0–120, id uuid. Run again. Expected: PASS.
- [ ] **Step 4: Pages.**
  - `/admin`: flagged studios first, then by name. Columns: name + address, status, created, last booking, upcoming, flags in words (« Bloqué depuis 4 jours », « 2 remboursements en retard »). One line per studio on phones: name, status, flags.
  - `/admin/studios/[slug]`: owners' emails, contact, dates, setup step, counts, the log. Buttons: « Ouvrir le tableau de bord », « Voir le site », and « Suspendre » (reason required) or « Rouvrir ». The confirmation says what guests and the owner will see. `payments_not_connected` and `setup_incomplete` each get a sentence.
  - `/admin/codes`: a note field and « Créer un code »; the new code shown once at the top with `CopyLink`; the list with its status, and « Annuler » on free codes only.
  - `/d` shows « Administration » when `admin_state()` isn't `none`. `lib/admin.ts` treats an error as `none`: this link must never break the studio list.
- [ ] **Step 5: Checks in parallel, then commit** `feat: admin pages for studios and invitation codes`.

---

### Task 4: What a suspended studio looks like

**Files:** Modify `lib/tenant.ts`, `lib/booking.ts`, `app/s/[host]/page.tsx`, `app/s/[host]/reserver/{page,actions,details-form}.tsx`, `components/studio-header.tsx`, `components/studio-home.tsx`, `app/d/[slug]/layout.tsx`, `lib/preview.ts` (if types need it), i18n files. Test: `tests/suspended.test.ts`.

**Produces:** `bookingOpen(studio: { status: string }): boolean` in `lib/tenant.ts`: false only for `suspended`, so the owner's draft preview keeps its buttons. `HoldError` gains `"closed"`. `isStudioClosed(error: { message?: string } | null): boolean` next to `isSlotTaken`.

- [ ] **Step 1: Failing tests.** `bookingOpen`: live and draft true, suspended false. `createHold` on a suspended studio returns `closed` before loading payment accounts. `createHold` with a cached live studio and an insert refused with `studio_closed` returns `closed`, and no payment row is created.
- [ ] **Step 2: Run them.** Expected: FAIL.
- [ ] **Step 3: Implement.** Run again. Expected: PASS.
- [ ] **Step 4: Screens.**
  - Studio page: every « Réserver » button goes; « Mes réservations » stays; the opening label is replaced by « Réservation en ligne fermée ».
  - `/reserver`: no steps. « Les réservations en ligne sont fermées pour le moment. » with the studio's phone and email when set, and a link to « Mes réservations ».
  - `/mes-reservations` and `/reserver/retour`: unchanged.
  - The studio's dashboard: a notice at the top, « Réservation en ligne suspendue. Vos réservations existantes restent valables. Contactez-nous pour la rouvrir. » The reason stays in the admin.
- [ ] **Step 5: Checks in parallel, then commit** `feat: suspended studios close online booking but keep existing bookings`.

---

### Task 5: Opening a studio's dashboard as admin

**Files:** Modify `lib/dashboard.ts`, `app/d/[slug]/layout.tsx`, `app/d/[slug]/agenda/page.tsx`, i18n files. Test: `tests/admin-access.test.ts`.

**Produces:** `StudioContext` gains `asAdmin: boolean`.

- [ ] **Step 1: Failing tests** for `getStudioContext`, with `createSessionClient` mocked over `fakeDb`:
  - staff member who is also an admin → role `staff`, `asAdmin` false, no `admin_note_visit` call;
  - not a member, `admin_state` `ok` → role `owner`, `asAdmin` true, `admin_note_visit` called with the studio's id;
  - not a member, `needs_code` → redirect to `/admin/verification`;
  - not a member, `none` → `notFound()`, even though a live studio's row is readable;
  - `admin_note_visit` fails → throws: no unrecorded access.
- [ ] **Step 2: Run them.** Expected: FAIL.
- [ ] **Step 3: Implement.** Ask for `admin_state` only when there is no membership, so members pay no extra query. A draft studio is invisible at `aal1`, so check `needs_code` before the missing-studio 404. Run again. Expected: PASS.
- [ ] **Step 4: Screens.** A bar above the content on every page of the studio: « Vous êtes dans {studio} en tant qu'administrateur. » with « Quitter » → `/admin/studios/{slug}`. The switcher says « Administrateur » instead of the role. `/agenda` is hidden from the menu and, opened directly, says calendar links are personal to the team.
- [ ] **Step 5: Checks in parallel, then commit** `feat: open a studio's dashboard as platform admin`.

---

### Task 6: Passkey

**Files:** Create `app/admin/securite/{page,passkeys}.tsx`, `app/connexion/passkey-button.tsx`. Modify `app/connexion/{page,form}.tsx`, `app/admin/layout.tsx`, i18n files. Test: `tests/passkey-next.test.ts`.

- [ ] **Step 1: Failing test** for `showsPasskey(next: string | undefined): boolean` in `lib/admin-rules.ts`: true for `/admin` and `/admin/codes`; false for `undefined`, `/d`, `/administrer`.
- [ ] **Step 2: Implement; run.** Expected: PASS.
- [ ] **Step 3: `/admin/securite`** (behind `requireAdmin()`; an `aal1` session is sent to `/admin/verification?next=/admin/securite` when it wants to change something): lists passkeys (name, added, last used), adds one with `registerPasskey()`, removes one after a confirmation. These calls run in the browser with `createBrowserSupabase()`.
- [ ] **Step 4: `/connexion?next=/admin`** gets « Continuer avec une clé d'accès », calling `signInWithPasskey()`, then a full page load of `next` through `safeRedirectPath`. `/admin` opens directly. Studio owners never see the button. Cancelling the prompt shows nothing; other failures: « La clé d'accès n'a pas fonctionné. Utilisez votre mot de passe. »
- [ ] **Step 5: Checks in parallel, then commit** `feat: passkey sign-in for the platform admin`.

---

### Task 7: Whole-feature checks

- [ ] Localhost, signed out: `/admin`, `/admin/codes`, `/admin/studios/sandbox-paris` go to sign-in. Signed in as an ordinary test owner: all three show the 404 page.
- [ ] **With the user** on localhost (they sign in and type every code): set up the phone code; list; create and cancel a code; open `sandbox-paris`; the banner and one log line; suspend it.
- [ ] While it is suspended: its page, `/reserver` and `/mes-reservations` at 375 px and 1440 px. Submit a booking form opened before the suspension: it says booking is closed. Reopen it and check the buttons return at once.
- [ ] Final Opus review of the branch; fix Important findings test-first.
- [ ] Update `CLAUDE.md` (layout, database guards, Pending), the vault hub, `Platform Admin & Billing.md`, `Build Log.md`, and tick « Platform admin » in `8-Week Plan.md`.
- [ ] Ask before pushing. After the deployment, **the user** adds a passkey on the live site, signs out, signs in with it, and confirms the admin opens without a code; then signs in with the password and confirms the code is asked.
