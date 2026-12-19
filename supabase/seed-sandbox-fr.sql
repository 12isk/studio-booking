-- French sandbox studio for Stripe test payments. Reachable only at http://sandbox-paris.localhost:3000
-- (no Vercel domain). Ask before applying it: the database is live.
-- Inserted as 'live' so its public pages render; went_live_at stays null, so it gets no evening digest.
-- Idempotent: safe to run more than once.
insert into public.studios (id, slug, name, status, country, currency, timezone, locale, booking_mode,
                            deposit_percent, buffer_minutes, slot_step_minutes, lead_time_minutes, horizon_days,
                            contact_email, address, onboarding_step)
values ('5b0d1e2a-0000-4000-8000-00000000a002', 'sandbox-paris', 'Studio Test Paris', 'live', 'FR', 'EUR', 'Europe/Paris', 'fr',
        'instant', 30, 0, 30, 60, 60, 'delivered@resend.dev', 'Paris, France', 'paiements')
on conflict (id) do nothing;

insert into public.rooms (id, studio_id, name, description, sort) values
  ('5b0d1e2a-0000-4000-8000-00000000b011', '5b0d1e2a-0000-4000-8000-00000000a002', 'Studio A', 'Cabine voix + régie', 1)
on conflict (id) do nothing;

insert into public.offerings (id, studio_id, kind, name, price_minor, duration_minutes, min_minutes, max_minutes, sort) values
  ('5b0d1e2a-0000-4000-8000-00000000c011', '5b0d1e2a-0000-4000-8000-00000000a002', 'hourly', 'Session à l''heure', 4000, null, 60, 480, 1)
on conflict (id) do nothing;

-- Every day 08:00-23:00
insert into public.opening_hours (studio_id, weekday, start_minute, end_minute)
select '5b0d1e2a-0000-4000-8000-00000000a002', d, 480, 1380 from generate_series(1, 7) d
 where not exists (select 1 from public.opening_hours where studio_id = '5b0d1e2a-0000-4000-8000-00000000a002');

-- Same owner as the partner studio (read only there).
insert into public.studio_members (studio_id, user_id, role)
select '5b0d1e2a-0000-4000-8000-00000000a002', m.user_id, 'owner'
  from public.studio_members m join public.studios s on s.id = m.studio_id
 where s.slug = 'demo-abidjan' and m.role = 'owner'
on conflict do nothing;
