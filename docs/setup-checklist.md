# Setup checklist: week 4 gate + week 5

Do this in one sitting (about 1 h). Everything here needs your accounts, so Claude can't do it for you. Never paste a secret into the chat.

## 1. Deploy (Vercel Hobby): done 2026-12-18

- [x] Repo pushed, Vercel project `studio-booking` deploys from `main`
- [x] App at https://studio.12isk.xyz, partner at https://demo-abidjan.studio.12isk.xyz
- [x] Env vars set (Production + Preview)
- [ ] Optional: re-add `SUPABASE_SECRET_KEY`, `CRON_SECRET`, `RESEND_API_KEY`, `STRIPE_SECRET_KEY` as **Sensitive** (Vercel flags them as readable)

New studio: Cloudflare CNAME `<slug>.studio` with the same target as `studio` (DNS only), plus the domain in Vercel. After changing an env var, redeploy.

## 2. Supabase Auth: done 2026-12-18

- [x] Site URL `https://studio.12isk.xyz`, redirect `https://studio.12isk.xyz/auth/callback` (sign-in links work on the live app)
- [x] Password sign-in confirmed with the owner account, password reset live (2026-12-19)

## 3. Resend: done 2026-12-18

- [x] Domain `studio.12isk.xyz`, `RESEND_API_KEY`, `EMAIL_FROM` = the bare address `reservations@studio.12isk.xyz` (no name, no `< >`: the code adds the studio's name itself)
- [x] Lookup-code emails sent from the live site

### Supabase's own emails (after the new email design is live)

- [ ] Supabase → Authentication → Emails. First copy the current « Reset password » and « Magic link » templates somewhere, so you can go back. Check that their link uses `{{ .ConfirmationURL }}`, as the new ones do.
- [ ] « Reset password »: subject « Choisissez un nouveau mot de passe », body = all of `docs/supabase-emails/mot-de-passe.html`
- [ ] « Magic link »: subject « Votre lien de connexion », body = all of `docs/supabase-emails/connexion.html`
- [ ] Ask for a password reset on `/connexion/mot-de-passe-oublie` and open the link in the same browser

## 4. Turn on app-tick (reminders, digest): done 2026-12-18, answers 200

The job `app-tick` runs every 5 min and does nothing until both Vault secrets hold real values. Both rows exist already (created 2026-12-18), so **update** them; don't create them again (create_secret fails with `duplicate key ... secrets_name_idx`).

`app_url` is set to `https://studio.12isk.xyz` (done, tick answers 200). Replace the cron secret with your real value: in the Supabase SQL editor, swap the text between the quotes for the exact `CRON_SECRET` you put on Vercel (no `<` `>`):

```sql
select vault.update_secret((select id from vault.secrets where name = 'cron_secret'), 'PASTE-YOUR-CRON-SECRET-HERE');
```

When you get a real domain later, update `app_url` the same way.

Check 10 minutes later: `select status_code, created from net._http_response order by created desc limit 3;` should show `200`.

## 5. Partner (Akan Music, slug `demo-abidjan`)

- [ ] `/d/demo-abidjan/paiement`: replace the placeholder Wave number `+2250700000000` with the partner's real Wave / Orange Money numbers and holder names.
- [ ] `/d/demo-abidjan/studio`: set the contact email (shown on the public page; gets deposit notices, cancellations and the evening digest).
- [ ] Book one real session end to end on the phone: hold → deposit → « Acompte reçu » → confirmation email → reminder.

## 6. Stripe (week 5)

1. Done: a test-mode sandbox ("12isk sandbox") exists and the Stripe connector in Claude can read it.
2. Settings → Connect → get started in the sandbox. Accounts v2, full dashboard: each studio owns its account and its money, pays Stripe's fees, and Stripe covers unrecovered losses. The platform never holds funds.
3. Developers → API keys → put the sandbox secret key in `.env.local` as `STRIPE_SECRET_KEY` (never in the chat).
4. `PLATFORM_EMAIL_ALERT` in `.env.local` and on Vercel: where the 7-day unhandled-refund alert goes.
5. Stripe CLI: `winget install Stripe.StripeCli`, then `stripe login` on the sandbox.
6. `STRIPE_WEBHOOK_SECRET`: run `stripe listen --events checkout.session.completed,account.updated,account.application.deauthorized,refund.updated,refund.failed --forward-connect-to localhost:3000/api/webhooks/stripe` and paste the `whsec_` value it prints into `.env.local`. Restart the dev server after changing env vars.
7. Before the first live French studio: activate the platform account on Stripe, put the live `STRIPE_SECRET_KEY` on Vercel, add a live webhook endpoint `https://studio.12isk.xyz/api/webhooks/stripe` that listens to **connected accounts** for `checkout.session.completed`, `account.updated`, `account.application.deauthorized`, `refund.updated` and `refund.failed`, and put its secret on Vercel as `STRIPE_WEBHOOK_SECRET`. Redeploy.

## Landing page contact details
Both are public and read when the site is built, so add them in Vercel (Production) before deploying, and redeploy after a change. A missing or badly written one hides its choice.
- [ ] `NEXT_PUBLIC_CONTACT_WHATSAPP`: the number with its country code, e.g. `+225 07 00 00 00 00`
- `NEXT_PUBLIC_CONTACT_EMAIL` is no longer used (2026-12-24): the contact form writes to `PLATFORM_EMAIL_ALERT`. It can be removed from Vercel.
- [ ] On a phone: the page moves smoothly, and WhatsApp, e-mail and « J'ai déjà un code » open the right place

## 7. Platform admin (week 7a)

Do these in order. Never paste a code, a key or a QR code into the chat.

- [ ] Supabase → Authentication → Multi-factor: App Authenticator (TOTP) enabled.
- [ ] Supabase → Authentication → Passkeys: enabled, Relying Party ID `studio.12isk.xyz`, origin `https://studio.12isk.xyz` only. Changing the ID later makes existing passkeys useless.
- [ ] Make your account an admin, in the SQL editor: `insert into public.platform_admins select id from auth.users where email = '<your sign-in email>';`
- [ ] **Right after**, open `/admin` and set up the phone code: until then, whoever has the password could set it up first. Scan the QR code on two devices if you can, so losing one doesn't lock you out. Confirming a code may sign out your other sessions.
- [ ] On the live site, `/admin/securite`: add a passkey on each device you use. After that, « Continuer avec une clé d'accès » on `/connexion?next=/admin` opens the admin alone. The password still asks for the code.

**Lost phone:**

1. Sign in to the Supabase dashboard, Authentication → Users → your account, and remove its factor.
2. Sign in to the app with the password and set up the code again at once.
3. In `/admin/securite`, remove your old passkeys and add them again: they are older than the new code, so they no longer open the admin alone. Remove any passkey you don't recognise.

**New password:** once the code is set up, Supabase refuses to change the password without it. Open the reset link: the page asks you to confirm the code first, then brings you back to choose the password.

## 8. Subscriptions (week 7b)

- [ ] Vercel: add `PLATFORM_PAYMENT_NOTE` (Production), the text owners see under « Comment payer »: your Wave / Orange Money number and the name on it, or an `https://` payment link. Redeploy. Without it they read « Contactez-nous pour payer. ».
- [ ] In `/admin`, set each paying studio's price and next payment date. A studio without a price is free: no reminder, never closed.

Card payments (France), first in the Stripe sandbox, then again in live mode, all on **your own** account, not a studio's:

- [ ] Settings → Billing → Customer portal: card update on, cancel **at period end**, plan changes off. Save (the portal doesn't open before the first save).
- [ ] Settings → Billing → Subscriptions and emails: retry failed payments, then **cancel the subscription**. Turn on receipt emails.
- [ ] Developers → Webhooks: endpoint `https://studio.12isk.xyz/api/webhooks/stripe-billing`, events from **your account**: `checkout.session.completed`, `customer.subscription.updated`, `customer.subscription.deleted`, `invoice.paid`. Put its secret on Vercel as `STRIPE_BILLING_WEBHOOK_SECRET`, then redeploy.
- [ ] Localhost needs no webhook for a first payment (the way back from Stripe copies it). For renewals: `stripe listen --events checkout.session.completed,customer.subscription.updated,customer.subscription.deleted,invoice.paid --forward-to localhost:3000/api/webhooks/stripe-billing`, and its secret in `.env.local`.
- [ ] Before swapping to live keys: cancel every sandbox subscription, or the admin can no longer set that studio's price.
- [ ] Before the first live French studio: the platform's Stripe account is activated, and an accountant has answered about VAT and invoices.

## 9. Legal pages

- [ ] A lawyer reads the texts (`lib/i18n/legal/`): both privacy pages, the studio notice, and above all the terms, which include the data processing part.
- [ ] Ask ARTCI whether this processing must be declared or authorised: Ivorian guests' data is stored in Paris.
- [ ] Ask the lawyer whether French studios must name a consumer mediator. The studio notice has no field for it.
- [ ] Ask the lawyer about EU law: does a guest have 14 days to withdraw from a booking, or is a session on a fixed date exempt (directive 2011/83/EU, article 16)? The pages say nothing about it yet.
- [ ] Ask the lawyer how the Digital Services Act and the Data Act apply to a service this small, and whether the terms' switching promises fit.
- [ ] If the company is registered outside the EU: name a representative in the EU (GDPR article 27, DSA article 13) and add it as `euRepresentative` in `lib/legal/platform.ts`.
- [ ] Check that the data processing agreements of Supabase, Vercel, Resend and Stripe are accepted on your accounts, and Vercel's postal address in `lib/i18n/legal/types.ts`.
- [ ] Contact requests arrive in your inbox: delete them after 12 months at most. The privacy page says so and nothing does it for you.
- [ ] Akan Music fills in « Mentions légales » at `/d/demo-abidjan/studio`.
- [ ] Once registered: fill in `PLATFORM_LEGAL` in `lib/legal/platform.ts`. That publishes the notice and the terms.

## 10. A studio's own domain

- [ ] In `/admin`, open the studio and add the address under « Domaine du studio ».
- [ ] Add the same address to the Vercel project `studio-booking`, page Domains, and send the studio the DNS record Vercel shows.
- [ ] When the DNS is in place, press « Vérifier ». The page opens at that address only after this check passes.
