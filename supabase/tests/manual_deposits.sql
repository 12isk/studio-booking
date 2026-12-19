-- Manual deposit provider: account settings, confirm, release, expiry.
-- Uses its own studio. Run against any database (e.g. Supabase SQL editor or the MCP).
-- Everything rolls back: the block always ends by raising RESULT with the outcomes.
-- Expected:
--   owner_save:ok row:manual/true/720 upsert:2/480 empty:check
--   six:check short_hold:check bad_instructions:check/check/check staff_save:not_allowed
--   confirm:confirmed pay:succeeded/wave/TX123 again:duplicate bad_method:bad_method
--   expired_free:confirmed late:refund_late_payment late_refund:manual_required/late_payment
--   release_confirmed:not_hold release:expired/failed outsider:not_allowed
--   confirm_started:refund_late_started started_after:expired/succeeded/manual_required/late_payment/6000
--   started_again:duplicate release_not_manual:no_manual_payment expire:expired/expired/hold
create or replace function pg_temp.mk_hold(s uuid, r uuid, t timestamptz, exp timestamptz) returns uuid
language plpgsql as $f$
declare b uuid; ref text;
begin
  insert into public.bookings (studio_id, room_id, during, status, guest_name, guest_phone, guest_email, currency,
                               total_minor, deposit_minor, price_snapshot, refund_rule_snapshot, hold_expires_at)
  values (s, r, tstzrange(t, t + interval '1 hour'), 'hold', 'G', '+2250700000000', 'g@example.invalid', 'XOF',
          20000, 6000, '{}', '[]', exp)
  returning id, reference into b, ref;
  insert into public.payments (studio_id, booking_id, provider, amount_minor, currency, provider_ref)
  values (s, b, 'manual', 6000, 'XOF', ref);
  return b;
end $f$;

do $$
declare
  s uuid;
  owner_u uuid := gen_random_uuid();
  staff_u uuid := gen_random_uuid();
  out_u uuid := gen_random_uuid();
  r uuid;
  b1 uuid; b2 uuid; b3 uuid; b4 uuid; b5 uuid; b6 uuid; b7 uuid; b8 uuid; b9 uuid;
  out text; bad text;
  t0 timestamptz := '2027-03-01 08:00+00';
  res text := '';
  one jsonb := '[{"method":"wave","number":"+2250700000000"}]';
  six jsonb := '[{"method":"wave","number":"1111"},{"method":"wave","number":"2222"},{"method":"wave","number":"3333"},
                 {"method":"wave","number":"4444"},{"method":"wave","number":"5555"},{"method":"wave","number":"6666"}]';
begin
  insert into public.studios (slug, name, country, currency, timezone, booking_mode)
  values ('manual-sql-test', 'SQL test', 'CI', 'XOF', 'Africa/Abidjan', 'instant') returning id into s;
  insert into public.rooms (studio_id, name) values (s, 'R');
  insert into auth.users (id, email, aud, role) values
    (owner_u, 'manualowner@example.invalid', 'authenticated', 'authenticated'),
    (staff_u, 'manualstaff@example.invalid', 'authenticated', 'authenticated'),
    (out_u, 'manualout@example.invalid', 'authenticated', 'authenticated');
  insert into public.studio_members (studio_id, user_id, role) values (s, owner_u, 'owner'), (s, staff_u, 'staff');

  -- Account settings (owner only).
  perform set_config('request.jwt.claims', json_build_object('sub', owner_u, 'role', 'authenticated')::text, true);
  execute 'set local role authenticated';
  begin perform public.set_manual_payment_account(s, one, 720); res := res || 'owner_save:ok ';
    exception when others then res := res || 'owner_save:' || sqlerrm || ' '; end;
  execute 'reset role';
  res := res || 'row:' || coalesce((select provider || '/' || charges_enabled || '/' || hold_minutes
                                      from public.payment_accounts where studio_id = s and provider = 'manual'), 'none') || ' ';

  execute 'set local role authenticated';
  begin perform public.set_manual_payment_account(s, one || '[{"method":"orange_money","number":"+2250500000000"}]', 480);
    exception when others then res := res || 'upsert_err:' || sqlerrm || ' '; end;
  execute 'reset role';
  res := res || 'upsert:' || (select jsonb_array_length(manual_instructions) || '/' || hold_minutes
                                from public.payment_accounts where studio_id = s and provider = 'manual') || ' ';

  execute 'set local role authenticated';
  begin perform public.set_manual_payment_account(s, '[]', 720); res := res || 'empty:ALLOWED ';
    exception when check_violation then res := res || 'empty:check '; when others then res := res || 'empty:' || sqlerrm || ' '; end;
  begin perform public.set_manual_payment_account(s, six, 720); res := res || 'six:ALLOWED ';
    exception when check_violation then res := res || 'six:check '; when others then res := res || 'six:' || sqlerrm || ' '; end;
  begin perform public.set_manual_payment_account(s, one, 30); res := res || 'short_hold:ALLOWED ';
    exception when check_violation then res := res || 'short_hold:check '; when others then res := res || 'short_hold:' || sqlerrm || ' '; end;
  out := '';
  foreach bad in array array['[{"method":"bitcoin","number":"+2250700000000"}]', '[{"method":"wave","number":"1"}]', '["wave"]'] loop
    begin perform public.set_manual_payment_account(s, bad::jsonb, 720); out := out || 'ALLOWED/';
      exception when check_violation then out := out || 'check/'; when others then out := out || sqlerrm || '/'; end;
  end loop;
  res := res || 'bad_instructions:' || rtrim(out, '/') || ' ';
  execute 'reset role';

  perform set_config('request.jwt.claims', json_build_object('sub', staff_u, 'role', 'authenticated')::text, true);
  execute 'set local role authenticated';
  begin perform public.set_manual_payment_account(s, one, 720); res := res || 'staff_save:ALLOWED ';
    exception when others then res := res || 'staff_save:' || sqlerrm || ' '; end;
  execute 'reset role';

  -- Fixtures (service side): holds with a pending manual payment each.
  select id into r from public.rooms where studio_id = s and is_active limit 1;
  b1 := pg_temp.mk_hold(s, r, t0, now() + interval '1 hour');
  b2 := pg_temp.mk_hold(s, r, t0 + interval '2 hours', now() + interval '1 hour');
  b7 := pg_temp.mk_hold(s, r, t0 + interval '10 hours', now() + interval '1 hour');
  b3 := pg_temp.mk_hold(s, r, t0 + interval '4 hours', now() - interval '1 minute');
  b4 := pg_temp.mk_hold(s, r, t0 + interval '4 hours', now() + interval '1 hour');   -- takes b3's slot
  b5 := pg_temp.mk_hold(s, r, t0 + interval '6 hours', now() + interval '1 hour');
  b6 := pg_temp.mk_hold(s, r, t0 + interval '8 hours', now() - interval '1 minute');

  execute 'set local role authenticated';
  begin res := res || 'confirm:' || public.confirm_manual_deposit(b1, 'wave', 'TX123') || ' ';
    exception when others then res := res || 'confirm:' || sqlerrm || ' '; end;
  execute 'reset role';
  res := res || 'pay:' || (select status || '/' || method || '/' || provider_payment_id from public.payments where booking_id = b1) || ' ';
  execute 'set local role authenticated';
  begin res := res || 'again:' || public.confirm_manual_deposit(b1, 'wave', 'TX123') || ' ';
    exception when others then res := res || 'again:' || sqlerrm || ' '; end;
  begin perform public.confirm_manual_deposit(b2, 'bitcoin', null); res := res || 'bad_method:ALLOWED ';
    exception when others then res := res || 'bad_method:' || sqlerrm || ' '; end;
  execute 'reset role';
  -- b2's hold runs out before staff confirm; the slot is still free.
  update public.bookings set hold_expires_at = now() - interval '1 minute' where id = b2;
  perform public.expire_holds();
  execute 'set local role authenticated';
  begin res := res || 'expired_free:' || public.confirm_manual_deposit(b2, 'orange_money', '') || ' ';
    exception when others then res := res || 'expired_free:' || sqlerrm || ' '; end;
  begin res := res || 'late:' || public.confirm_manual_deposit(b3, 'wave', null) || ' ';
    exception when others then res := res || 'late:' || sqlerrm || ' '; end;
  execute 'reset role';
  res := res || 'late_refund:' || coalesce((select status || '/' || reason from public.refunds where booking_id = b3), 'none') || ' ';
  execute 'set local role authenticated';
  begin perform public.release_manual_hold(b5); exception when others then res := res || 'release_err:' || sqlerrm || ' '; end;
  begin perform public.release_manual_hold(b1); res := res || 'release_confirmed:ALLOWED ';
    exception when others then res := res || 'release_confirmed:' || sqlerrm || ' '; end;
  execute 'reset role';
  res := res || 'release:' || (select b.status || '/' || p.status from public.bookings b join public.payments p on p.booking_id = b.id where b.id = b5) || ' ';

  perform set_config('request.jwt.claims', json_build_object('sub', out_u, 'role', 'authenticated')::text, true);
  execute 'set local role authenticated';
  begin perform public.confirm_manual_deposit(b7, 'wave', null); res := res || 'outsider:ALLOWED ';
    exception when others then res := res || 'outsider:' || sqlerrm || ' '; end;
  execute 'reset role';

  -- Session already started: the deposit is recorded and refunded, not confirmed. No manual payment: nothing to release.
  b8 := pg_temp.mk_hold(s, r, date_trunc('hour', now()) - interval '1 hour', now() + interval '1 hour');
  b9 := pg_temp.mk_hold(s, r, t0 + interval '12 hours', now() + interval '1 hour');
  delete from public.payments where booking_id = b9;
  perform set_config('request.jwt.claims', json_build_object('sub', staff_u, 'role', 'authenticated')::text, true);
  execute 'set local role authenticated';
  begin res := res || 'confirm_started:' || public.confirm_manual_deposit(b8, 'wave', null) || ' ';
    exception when others then res := res || 'confirm_started:' || sqlerrm || ' '; end;
  execute 'reset role';
  -- The guest paid before the start, staff saw it after: the money is recorded and must go back.
  res := res || 'started_after:' || coalesce((select b.status || '/' || p.status || '/' || r.status || '/' || r.reason || '/' || r.amount_minor
      from public.bookings b join public.payments p on p.booking_id = b.id left join public.refunds r on r.booking_id = b.id
     where b.id = b8), 'none') || ' ';
  execute 'set local role authenticated';
  begin res := res || 'started_again:' || public.confirm_manual_deposit(b8, 'wave', null) || ' ';
    exception when others then res := res || 'started_again:' || sqlerrm || ' '; end;
  begin perform public.release_manual_hold(b9); res := res || 'release_not_manual:ALLOWED ';
    exception when others then res := res || 'release_not_manual:' || sqlerrm || ' '; end;
  execute 'reset role';

  perform public.expire_holds();
  res := res || 'expire:' || (select b.status || '/' || p.status from public.bookings b join public.payments p on p.booking_id = b.id where b.id = b6)
             || '/' || (select status from public.bookings where id = b7) || ' ';

  raise exception 'RESULT %', res;
end $$;
