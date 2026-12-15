# Studio Booking

Multi-tenant booking SaaS for recording studios in France and Côte d'Ivoire. One Next.js app; each studio is a tenant resolved from the host (`<slug>.<domain>` or a custom domain).

Technical plan: https://claude.ai/artifact/9y94cBLMsBWrEx9sL7ajNs · PRD: https://claude.ai/artifact/9fwXMhCTwDARwdjZ62DggA

## Run locally

```bash
cp .env.example .env.local   # fill in the publishable key (and the secret key when needed)
# Node 22.12+ (see .nvmrc). Older Node makes npm skip the vitest/rolldown native binding.
npm install
npm run dev                  # app: http://localhost:3000, a studio: http://demo-abidjan.localhost:3000
npm test                     # unit tests (slots, pricing, time zones, host parsing)
npm run typecheck && npm run lint && npm run build
```

Studio pages only render for studios with `status = 'live'`, and a studio can only go live once a payment account is connected (enforced in SQL).

## Layout

| Path | What |
| --- | --- |
| `proxy.ts` | Host → tenant rewrite to `/s/[host]`; refreshes the Supabase session on the app host |
| `lib/host.ts`, `lib/tenant.ts` | Host parsing; cached studio lookup (`"use cache"`, tag `host:<host>`) |
| `lib/time.ts`, `lib/slots.ts` | Local ↔ UTC conversion, slot generation (DST-safe) |
| `lib/pricing.ts`, `lib/money.ts` | Quotes, deposits (XOF multiple of 5), refund tiers |
| `lib/supabase/*` | anon, session, browser and service-role clients |
| `app/s/[host]` | Public studio site |
| `app/connexion`, `app/auth/callback`, `app/d` | Staff sign-in and dashboard |
| `supabase/migrations` | Schema, RLS, functions (applied to project `mvkwmutuwdlaefspuguq`) |
| `supabase/seed.sql` | Placeholder design-partner studio (replace with real data) |
