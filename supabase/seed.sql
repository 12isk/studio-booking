-- Design partner placeholder (Abidjan). Replace names, prices and hours with the real ones.
-- Stays 'draft' until a payment account is connected (studios_go_live trigger).
-- Idempotent: safe to run more than once.
insert into public.studios (id, slug, name, country, currency, timezone, locale, booking_mode,
                            deposit_percent, buffer_minutes, slot_step_minutes, lead_time_minutes, horizon_days,
                            contact_email, address, done_for_you, onboarding_step)
values ('5b0d1e2a-0000-4000-8000-00000000a001', 'demo-abidjan', 'Studio Démo Abidjan', 'CI', 'XOF', 'Africa/Abidjan', 'fr',
        'instant', 30, 30, 30, 120, 60, null, 'Abidjan, Côte d''Ivoire', true, 'paiements')
on conflict (id) do nothing;

insert into public.rooms (id, studio_id, name, description, sort) values
  ('5b0d1e2a-0000-4000-8000-00000000b001', '5b0d1e2a-0000-4000-8000-00000000a001', 'Studio A', 'Cabine voix + régie', 1),
  ('5b0d1e2a-0000-4000-8000-00000000b002', '5b0d1e2a-0000-4000-8000-00000000a001', 'Studio B', 'Pré-production et podcast', 2)
on conflict (id) do nothing;

insert into public.offerings (id, studio_id, kind, name, price_minor, duration_minutes, min_minutes, max_minutes, sort) values
  ('5b0d1e2a-0000-4000-8000-00000000c001', '5b0d1e2a-0000-4000-8000-00000000a001', 'hourly',  'Session à l''heure', 10000, null, 120, 720, 1),
  ('5b0d1e2a-0000-4000-8000-00000000c002', '5b0d1e2a-0000-4000-8000-00000000a001', 'block',   'Bloc 4h',            35000, 240, null, null, 2),
  ('5b0d1e2a-0000-4000-8000-00000000c003', '5b0d1e2a-0000-4000-8000-00000000a001', 'service', 'Mix d''un titre',    25000, 120, null, null, 3)
on conflict (id) do nothing;

insert into public.addons (id, studio_id, name, per_hour, price_minor) values
  ('5b0d1e2a-0000-4000-8000-00000000d001', '5b0d1e2a-0000-4000-8000-00000000a001', 'Ingénieur son', true, 5000)
on conflict (id) do nothing;

-- Mon-Sat 10:00-22:00, Sun 14:00-20:00, all rooms
insert into public.opening_hours (studio_id, weekday, start_minute, end_minute)
select '5b0d1e2a-0000-4000-8000-00000000a001', d, case when d = 7 then 840 else 600 end, case when d = 7 then 1200 else 1320 end
  from generate_series(1, 7) d
 where not exists (select 1 from public.opening_hours where studio_id = '5b0d1e2a-0000-4000-8000-00000000a001');
