# Setup checklist: week 4 gate + week 5

Do this in one sitting (about 1 h). Everything here needs your accounts, so Claude can't do it for you. Never paste a secret into the chat.

## 1. Deploy (Vercel Hobby)

1. Push the code to https://github.com/12isk/studio-booking (clone it first; the local folder is a file copy).
2. Vercel → Add New Project → import the repo. Framework: Next.js. Node 24.
3. Domain: buy or pick `platform.tld`, then add both `platform.tld` and `*.platform.tld` to the project (the wildcard needs Vercel nameservers).
4. Env vars (Production + Preview):
   - `NEXT_PUBLIC_SUPABASE_URL`, `NEXT_PUBLIC_SUPABASE_PUBLISHABLE_KEY`, `SUPABASE_SECRET_KEY`: copy them from `.env.local`.
   - `NEXT_PUBLIC_ROOT_DOMAIN` = `platform.tld`
   - `NEXT_PUBLIC_APP_URL` = `https://app.platform.tld` (or the root)
   - `CRON_SECRET`: a new random value. In PowerShell: `[Convert]::ToBase64String((1..32 | % { [byte](Get-Random -Max 256) }))`
   - `RESEND_API_KEY`, `EMAIL_FROM` (step 3)
5. Redeploy and open `https://app.platform.tld/connexion`.

## 2. Supabase Auth

Dashboard → Authentication → URL Configuration:
- Site URL = the `NEXT_PUBLIC_APP_URL` value.
- Redirect URLs (exact, no wildcards): `https://app.platform.tld/auth/callback`, `http://localhost:3000/auth/callback`.

## 3. Resend

1. Resend → Domains → add `mail.platform.tld` → add the DNS records it shows in Vercel DNS → wait for Verified.
2. Create an API key (sending access only) → `RESEND_API_KEY` in Vercel and `.env.local`.
3. `EMAIL_FROM` = the bare address `reservations@studio.12isk.xyz` (no name, no `< >`: the code adds the studio's name itself).

## 4. Turn on app-tick (reminders, digest)

The job `app-tick` runs every 5 min and does nothing until both Vault secrets hold real values. Both rows exist already (created 2026-12-18), so **update** them; don't create them again (create_secret fails with `duplicate key ... secrets_name_idx`).

`app_url` is set to `https://studio.12isk.xyz` (done, tick answers 200). Replace the cron secret with your real value: in the Supabase SQL editor, swap the text between the quotes for the exact `CRON_SECRET` you put on Vercel (no `<` `>`):

```sql
select vault.update_secret((select id from vault.secrets where name = 'cron_secret'), 'PASTE-YOUR-CRON-SECRET-HERE');
```

When you get a real domain later, update `app_url` the same way.

Check 10 minutes later: `select status_code, created from net._http_response order by created desc limit 3;` should show `200`.

## 5. Partner (demo-abidjan)

- `/d/demo-abidjan/paiement`: replace the placeholder Wave number `+2250700000000` with the partner's real Wave / Orange Money numbers and holder names.
- Set the studio `contact_email` (gets deposit notices and the evening digest).
- Book one real session end to end on the phone: hold → deposit → « Acompte reçu » → confirmation email → reminder.

## 6. Stripe (week 5)

1. Done: a test-mode sandbox ("12isk sandbox") exists and the Stripe connector in Claude can read it.
2. Settings → Connect → get started → choose **Standard** accounts (each studio owns its account and its money; the platform never holds funds).
3. Developers → API keys → put the test secret key in `.env.local` as `STRIPE_SECRET_KEY` (never in the chat).
4. The webhook secret (`STRIPE_WEBHOOK_SECRET`) comes later, when the webhook route exists: `stripe listen --forward-to localhost:3000/api/webhooks/stripe` locally.
