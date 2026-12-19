-- Card deposits: what apply_payment_success() does with a Stripe payment, and who can write Stripe accounts.
-- Uses its own studio. Run against any database (e.g. Supabase SQL editor or the MCP).
-- Everything rolls back: the block always ends by raising RESULT with the outcomes.
-- Expected:
--   in_time:confirmed again:duplicate expired_free:confirmed
--   slot_taken:refund_late_payment/pending started:refund_late_started/pending booking:expired
--   stripe_needs_mode:check owner_writes_stripe:denied
create or replace function pg_temp.mk_card(s uuid, r uuid, t timestamptz, exp timestamptz) returns uuid
language plpgsql as $f$
declare b uuid; p uuid;
begin
  insert into public.bookings (studio_id, room_id, during, status, guest_name, guest_phone, guest_email, currency,
                               total_minor, deposit_minor, price_snapshot, refund_rule_snapshot, hold_expires_at)
  values (s, r, tstzrange(t, t + interval '1 hour'), 'hold', 'G', '+33600000000', 'g@example.invalid', 'EUR',
          4000, 1200, '{}', '[]', exp)
  returning id into b;
  insert into public.payments (studio_id, booking_id, provider, amount_minor, currency, provider_ref)
  values (s, b, 'stripe', 1200, 'EUR', 'cs_test_' || b) returning id into p;
  return p;
end $f$;

do $$
declare
  s uuid; r uuid;
  u uuid := gen_random_uuid();
  p1 uuid; p2 uuid; p3 uuid; p4 uuid;
  t0 timestamptz := '2027-03-01 08:00+00';
  res text := '';
begin
  insert into public.studios (slug, name, country, currency, timezone, booking_mode)
  values ('stripe-sql-test', 'Stripe SQL', 'FR', 'EUR', 'Europe/Paris', 'instant') returning id into s;
  insert into public.rooms (studio_id, name) values (s, 'R') returning id into r;
  insert into auth.users (id, email, aud, role) values (u, 'stripesql@example.invalid', 'authenticated', 'authenticated');
  insert into public.studio_members (studio_id, user_id, role) values (s, u, 'owner');

  -- Read the refund row in its own statement: the call's writes aren't visible in the statement that made it.
  p1 := pg_temp.mk_card(s, r, t0, now() + interval '10 minutes');
  res := res || 'in_time:' || public.apply_payment_success(p1, 'pi_1', 'card', null) || ' ';
  res := res || 'again:' || public.apply_payment_success(p1, 'pi_1', 'card', null) || ' ';

  p2 := pg_temp.mk_card(s, r, t0 + interval '2 hours', now() - interval '1 minute');
  perform public.expire_holds();
  res := res || 'expired_free:' || public.apply_payment_success(p2, 'pi_2', 'card', null) || ' ';

  p3 := pg_temp.mk_card(s, r, t0 + interval '4 hours', now() - interval '1 minute');
  perform pg_temp.mk_card(s, r, t0 + interval '4 hours', now() + interval '10 minutes');   -- takes p3's slot
  res := res || 'slot_taken:' || public.apply_payment_success(p3, 'pi_3', 'card', null) || '/';
  res := res || coalesce((select status::text from public.refunds where payment_id = p3), 'none') || ' ';

  p4 := pg_temp.mk_card(s, r, date_trunc('hour', now()) - interval '1 hour', now() + interval '10 minutes');
  res := res || 'started:' || public.apply_payment_success(p4, 'pi_4', 'card', null) || '/';
  res := res || coalesce((select status::text from public.refunds where payment_id = p4), 'none') || ' ';
  res := res || 'booking:' || (select b.status from public.bookings b join public.payments p on p.booking_id = b.id where p.id = p4) || ' ';

  begin
    insert into public.payment_accounts (studio_id, provider, stripe_account_id) values (s, 'stripe', 'acct_sql_test');
    res := res || 'stripe_needs_mode:ALLOWED ';
  exception when check_violation then res := res || 'stripe_needs_mode:check '; end;

  perform set_config('request.jwt.claims', json_build_object('sub', u, 'role', 'authenticated')::text, true);
  execute 'set local role authenticated';
  begin
    insert into public.payment_accounts (studio_id, provider, stripe_account_id, stripe_livemode, charges_enabled)
    values (s, 'stripe', 'acct_sql_test', false, true);
    res := res || 'owner_writes_stripe:ALLOWED ';
  exception when insufficient_privilege then res := res || 'owner_writes_stripe:denied '; end;
  execute 'reset role';

  raise exception 'RESULT %', res;
end $$;
