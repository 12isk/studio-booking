-- Fake data for load tests: 200 live studios, 400 rooms, 200,000 bookings. THROWAWAY DATABASES ONLY.
-- Refuses to run where real studios exist. Emails end in .invalid, so nothing can ever be delivered.
\set ON_ERROR_STOP on
do $$ begin
  if exists (select 1 from public.studios where slug not like 'load-%') then
    raise exception 'this database has real studios: load data refused';
  end if;
end $$;
begin;
set local session_replication_role = replica; -- triggers off for speed; no_double_booking is still enforced

insert into public.studios (id, slug, name, status, country, currency, timezone, booking_mode, buffer_minutes, went_live_at)
select md5('studio' || s)::uuid, 'load-' || s, 'Load ' || s, 'live',
       case when s % 2 = 0 then 'CI' else 'FR' end, case when s % 2 = 0 then 'XOF' else 'EUR' end,
       case when s % 2 = 0 then 'Africa/Abidjan' else 'Europe/Paris' end, 'instant', 30, now()
  from generate_series(1, 200) s;
insert into public.rooms (id, studio_id, name, sort)
select md5('room' || s || '-' || r)::uuid, md5('studio' || s)::uuid, 'Room ' || r, r
  from generate_series(1, 200) s, generate_series(1, 2) r;
insert into public.offerings (id, studio_id, kind, name, price_minor, min_minutes, max_minutes)
select md5('offering' || s)::uuid, md5('studio' || s)::uuid, 'hourly', 'Session', 10000, 60, 240 from generate_series(1, 200) s;
insert into public.opening_hours (studio_id, weekday, start_minute, end_minute)
select md5('studio' || s)::uuid, d, 480, 1380 from generate_series(1, 200) s, generate_series(1, 7) d;
insert into public.payment_accounts (studio_id, provider, charges_enabled, manual_instructions, hold_minutes)
select md5('studio' || s)::uuid, 'manual', true, '[{"method":"wave","number":"+2250100000001","name":"Load"}]'::jsonb, 60 from generate_series(1, 200) s;
insert into auth.users (id, email) select md5('user' || s)::uuid, 'owner' || s || '@load.invalid' from generate_series(1, 200) s;
insert into public.studio_members (studio_id, user_id, role)
select md5('studio' || s)::uuid, md5('user' || s)::uuid, 'owner' from generate_series(1, 200) s;

-- 500 per room, two 3 h sessions a day: about 220 days back and 30 ahead.
insert into public.bookings (reference, id, studio_id, room_id, offering_id, during, occupied, status, guest_name, guest_phone, guest_email,
                             currency, total_minor, deposit_minor, price_snapshot, refund_rule_snapshot, confirmed_at, cancelled_at, created_at)
select 'L' || s || '-' || r || '-' || n, md5('booking' || s || '-' || r || '-' || n)::uuid, md5('studio' || s)::uuid, md5('room' || s || '-' || r)::uuid, md5('offering' || s)::uuid,
       tstzrange(t, t + interval '3 hours'), tstzrange(t, t + interval '210 minutes'),
       (case when n % 10 = 0 then 'cancelled_by_client' when t < now() then 'completed' when n % 10 = 1 then 'pending_approval' else 'confirmed' end)::public.booking_status,
       'Guest ' || n, '+22507' || lpad((s * 1000 + n % 150)::text, 8, '0'), 'guest' || (s * 1000 + n % 150) || '@load.invalid',
       case when s % 2 = 0 then 'XOF' else 'EUR' end, 30000, 9000, '{}', '{}', t - interval '5 days', case when n % 10 = 0 then t - interval '2 days' end, t - interval '6 days'
  from generate_series(1, 200) s, generate_series(1, 2) r, generate_series(0, 499) n,
       lateral (select date_trunc('day', now()) - interval '220 days' + (n / 2) * interval '1 day' + (case n % 2 when 0 then 10 else 15 end) * interval '1 hour' as t) x;
insert into public.payments (id, studio_id, booking_id, provider, status, amount_minor, currency, provider_ref, succeeded_at, created_at)
select md5('payment' || id)::uuid, studio_id, id, 'manual', 'succeeded', deposit_minor, currency, 'load:' || id, created_at, created_at from public.bookings;
insert into public.refunds (studio_id, booking_id, payment_id, amount_minor, reason, status, created_at)
select studio_id, id, md5('payment' || id)::uuid, deposit_minor, 'client_cancel', 'manual_done', cancelled_at from public.bookings where cancelled_at is not null;
insert into public.email_log (studio_id, booking_id, kind, to_email, created_at)
select studio_id, id, 'booking_confirmed', guest_email, created_at from public.bookings;
insert into public.booking_events (booking_id, studio_id, to_status, actor) select id, studio_id, status, 'load' from public.bookings;
commit;
vacuum analyze;
