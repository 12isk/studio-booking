-- Requests, studio cancellations, request expiry and the refund rows they create.
-- Uses its own studio. Run against any database (e.g. Supabase SQL editor or the MCP).
-- Everything rolls back: the block always ends by raising RESULT with the outcomes.
-- Expected:
--   approve:confirmed again:not_pending
--   decline:manual_required refund:declined/manual_required/6000 decline_again:not_pending
--   outsider:not_allowed outsider_approve:not_allowed outsider_cancel:not_allowed
--   cancel:manual_required cancel_refund:studio_cancel/6000 cancel_pending:not_confirmed
--   cancel_manual:none cancel_started:started approve_started:started
--   direct_decline:status_via_rpc_only direct_cancel:status_via_rpc_only
--   direct_revive:status_via_rpc_only direct_approve:status_via_rpc_only
--   expire:2 expired_late:declined/request_expired expired_started:declined still_pending:pending_approval
--   stripe_refund:pending outsider_done:not_allowed refund_done:manual_done refund_done_again:not_allowed

-- A paid request: hold + succeeded payment through apply_payment_success (studio in request mode).
create or replace function pg_temp.mk_paid(s uuid, r uuid, t timestamptz, prov public.payment_provider) returns uuid
language plpgsql as $f$
declare b uuid; ref text; p uuid;
begin
  insert into public.bookings (studio_id, room_id, during, status, guest_name, guest_phone, guest_email, currency,
                               total_minor, deposit_minor, price_snapshot, refund_rule_snapshot, hold_expires_at)
  values (s, r, tstzrange(t, t + interval '1 hour'), 'hold', 'G', '+2250700000000', 'g@example.invalid', 'XOF',
          20000, 6000, '{}', '[]', now() + interval '1 hour')
  returning id, reference into b, ref;
  insert into public.payments (studio_id, booking_id, provider, amount_minor, currency, provider_ref)
  values (s, b, prov, 6000, 'XOF', ref) returning id into p;
  perform public.apply_payment_success(p, 'TX-' || ref, 'wave', null);
  return b;
end $f$;

-- A staff-made confirmed booking with no payment.
create or replace function pg_temp.mk_manual(s uuid, r uuid, t timestamptz) returns uuid
language plpgsql as $f$
declare b uuid;
begin
  insert into public.bookings (studio_id, room_id, during, status, source, guest_name, guest_phone, currency,
                               total_minor, deposit_minor, price_snapshot, refund_rule_snapshot, confirmed_at)
  values (s, r, tstzrange(t, t + interval '1 hour'), 'confirmed', 'manual', 'M', '+2250700000001', 'XOF',
          20000, 0, '{}', '[]', now())
  returning id into b;
  return b;
end $f$;

do $$
declare
  s uuid;
  staff_u uuid := gen_random_uuid();
  out_u uuid := gen_random_uuid();
  r uuid;
  b1 uuid; b2 uuid; b3 uuid; b4 uuid; b5 uuid; b6 uuid; b7 uuid; b8 uuid;
  rf uuid;
  t0 timestamptz := '2027-04-01 08:00+00';
  past timestamptz := date_trunc('hour', now()) - interval '1 hour';
  res text := '';
  n int;
begin
  insert into public.studios (slug, name, country, currency, timezone, booking_mode)
  values ('requests-sql-test', 'SQL test', 'CI', 'XOF', 'Africa/Abidjan', 'request') returning id into s;
  insert into public.rooms (studio_id, name) values (s, 'R');
  insert into auth.users (id, email, aud, role) values
    (staff_u, 'reqstaff@example.invalid', 'authenticated', 'authenticated'),
    (out_u, 'reqout@example.invalid', 'authenticated', 'authenticated');
  insert into public.studio_members (studio_id, user_id, role) values (s, staff_u, 'staff');

  select id into r from public.rooms where studio_id = s and is_active limit 1;
  b1 := pg_temp.mk_paid(s, r, t0, 'manual');
  b2 := pg_temp.mk_paid(s, r, t0 + interval '2 hours', 'manual');
  b3 := pg_temp.mk_paid(s, r, t0 + interval '4 hours', 'manual');
  b4 := pg_temp.mk_manual(s, r, t0 + interval '6 hours');
  b5 := pg_temp.mk_manual(s, r, past - interval '3 hours');                 -- started
  b6 := pg_temp.mk_paid(s, r, t0 + interval '12 hours', 'manual');          -- request paid in time, session since started
  update public.bookings set during = tstzrange(past, past + interval '1 hour') where id = b6;
  b7 := pg_temp.mk_paid(s, r, t0 + interval '8 hours', 'manual');           -- request past its expiry
  update public.bookings set request_expires_at = now() - interval '1 minute' where id = b7;
  b8 := pg_temp.mk_paid(s, r, t0 + interval '10 hours', 'stripe');

  perform set_config('request.jwt.claims', json_build_object('sub', staff_u, 'role', 'authenticated')::text, true);
  execute 'set local role authenticated';
  begin res := res || 'approve:' || public.approve_request(b1) || ' ';
    exception when others then res := res || 'approve:' || sqlerrm || ' '; end;
  begin res := res || 'again:' || public.approve_request(b1) || ' ';
    exception when others then res := res || 'again:' || sqlerrm || ' '; end;
  begin res := res || 'decline:' || public.decline_request(b2, ' Studio fermé ') || ' ';
    exception when others then res := res || 'decline:' || sqlerrm || ' '; end;
  execute 'reset role';
  res := res || 'refund:' || coalesce((select reason || '/' || status || '/' || amount_minor from public.refunds where booking_id = b2), 'none') || ' ';
  execute 'set local role authenticated';
  begin res := res || 'decline_again:' || public.decline_request(b2, null) || ' ';
    exception when others then res := res || 'decline_again:' || sqlerrm || ' '; end;
  execute 'reset role';

  perform set_config('request.jwt.claims', json_build_object('sub', out_u, 'role', 'authenticated')::text, true);
  execute 'set local role authenticated';
  begin res := res || 'outsider:' || public.decline_request(b3, null) || ' ';
    exception when others then res := res || 'outsider:' || sqlerrm || ' '; end;
  begin res := res || 'outsider_approve:' || public.approve_request(b3) || ' ';
    exception when others then res := res || 'outsider_approve:' || sqlerrm || ' '; end;
  begin res := res || 'outsider_cancel:' || public.cancel_booking_by_studio(b4, null) || ' ';
    exception when others then res := res || 'outsider_cancel:' || sqlerrm || ' '; end;
  execute 'reset role';

  perform set_config('request.jwt.claims', json_build_object('sub', staff_u, 'role', 'authenticated')::text, true);
  execute 'set local role authenticated';
  begin res := res || 'cancel:' || public.cancel_booking_by_studio(b1, 'Panne') || ' ';
    exception when others then res := res || 'cancel:' || sqlerrm || ' '; end;
  execute 'reset role';
  res := res || 'cancel_refund:' || coalesce((select reason || '/' || amount_minor from public.refunds where booking_id = b1), 'none') || ' ';
  execute 'set local role authenticated';
  begin res := res || 'cancel_pending:' || public.cancel_booking_by_studio(b3, null) || ' ';
    exception when others then res := res || 'cancel_pending:' || sqlerrm || ' '; end;
  begin res := res || 'cancel_manual:' || public.cancel_booking_by_studio(b4, null) || ' ';
    exception when others then res := res || 'cancel_manual:' || sqlerrm || ' '; end;
  begin res := res || 'cancel_started:' || public.cancel_booking_by_studio(b5, null) || ' ';
    exception when others then res := res || 'cancel_started:' || sqlerrm || ' '; end;
  begin res := res || 'approve_started:' || public.approve_request(b6) || ' ';
    exception when others then res := res || 'approve_started:' || sqlerrm || ' '; end;
  begin update public.bookings set status = 'declined' where id = b3; res := res || 'direct_decline:ALLOWED ';
    exception when others then res := res || 'direct_decline:' || sqlerrm || ' '; end;
  begin update public.bookings set status = 'cancelled_by_studio' where id = b3; res := res || 'direct_cancel:ALLOWED ';
    exception when others then res := res || 'direct_cancel:' || sqlerrm || ' '; end;
  begin update public.bookings set status = 'confirmed' where id = b2; res := res || 'direct_revive:ALLOWED ';
    exception when others then res := res || 'direct_revive:' || sqlerrm || ' '; end;
  begin update public.bookings set status = 'confirmed' where id = b3; res := res || 'direct_approve:ALLOWED ';
    exception when others then res := res || 'direct_approve:' || sqlerrm || ' '; end;
  execute 'reset role';

  -- Count only this test's bookings: the function's return value is database-wide.
  perform public.expire_requests();
  res := res || 'expire:' || (select count(*) from public.bookings
                               where id in (b1, b2, b3, b4, b5, b6, b7, b8) and cancel_reason = 'request_expired') || ' ';
  res := res || 'expired_late:' || (select status || '/' || cancel_reason from public.bookings where id = b7) || ' ';
  res := res || 'expired_started:' || (select status from public.bookings where id = b6) || ' ';
  res := res || 'still_pending:' || (select status from public.bookings where id = b3) || ' ';

  execute 'set local role authenticated';
  begin res := res || 'stripe_refund:' || public.decline_request(b8, null) || ' ';
    exception when others then res := res || 'stripe_refund:' || sqlerrm || ' '; end;
  select id into rf from public.refunds where booking_id = b2;
  execute 'reset role';
  perform set_config('request.jwt.claims', json_build_object('sub', out_u, 'role', 'authenticated')::text, true);
  execute 'set local role authenticated';
  begin perform public.mark_refund_done(rf, 'TX0'); res := res || 'outsider_done:ALLOWED ';
    exception when others then res := res || 'outsider_done:' || sqlerrm || ' '; end;
  execute 'reset role';
  perform set_config('request.jwt.claims', json_build_object('sub', staff_u, 'role', 'authenticated')::text, true);
  execute 'set local role authenticated';
  begin perform public.mark_refund_done(rf, 'TX9'); exception when others then res := res || 'done_err:' || sqlerrm || ' '; end;
  execute 'reset role';
  res := res || 'refund_done:' || (select status from public.refunds where id = rf) || ' ';
  execute 'set local role authenticated';
  begin perform public.mark_refund_done(rf, 'TX9'); res := res || 'refund_done_again:ALLOWED ';
    exception when others then res := res || 'refund_done_again:' || sqlerrm || ' '; end;
  execute 'reset role';

  raise exception 'RESULT %', res;
end $$;
