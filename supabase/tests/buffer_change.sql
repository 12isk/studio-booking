-- Raising the pause between sessions must not disturb bookings already made back to back.
-- Uses its own studio. Run against any database (e.g. Supabase SQL editor or the MCP).
-- Everything rolls back: the block always ends by raising RESULT with the outcomes.
-- Expected:
--   approve:confirmed paid:confirmed refunds:0 reminder:ok
--   new_booking:t moved:t staff_occupied:kept
do $$
declare
  s uuid; r uuid;
  u uuid := gen_random_uuid();
  t0 timestamptz := '2027-06-01 08:00+00';
  req uuid; h uuid; p uuid; b uuid;
  before tstzrange;
  res text := '';
begin
  insert into public.studios (slug, name, country, currency, timezone, booking_mode, buffer_minutes)
  values ('buffer-sql-test', 'SQL test', 'CI', 'XOF', 'Africa/Abidjan', 'instant', 0) returning id into s;
  insert into public.rooms (studio_id, name) values (s, 'R') returning id into r;
  insert into auth.users (id, email, aud, role) values (u, 'buffersql@example.invalid', 'authenticated', 'authenticated');
  insert into public.studio_members (studio_id, user_id, role) values (s, u, 'staff');

  insert into public.bookings (studio_id, room_id, during, status, guest_name, guest_phone, guest_email, currency, total_minor, deposit_minor, price_snapshot, refund_rule_snapshot)
  values (s, r, tstzrange(t0, t0 + interval '2 hours'), 'pending_approval', 'A', '+2250700000000', 'a@example.invalid', 'XOF', 20000, 6000, '{}', '[]') returning id into req;
  insert into public.bookings (studio_id, room_id, during, status, guest_name, guest_phone, guest_email, currency, total_minor, deposit_minor, price_snapshot, refund_rule_snapshot)
  values (s, r, tstzrange(t0 + interval '2 hours', t0 + interval '4 hours'), 'confirmed', 'B', '+2250700000000', 'b@example.invalid', 'XOF', 20000, 6000, '{}', '[]');
  insert into public.bookings (studio_id, room_id, during, status, guest_name, guest_phone, guest_email, currency, total_minor, deposit_minor, price_snapshot, refund_rule_snapshot, hold_expires_at)
  values (s, r, tstzrange(t0 + interval '6 hours', t0 + interval '8 hours'), 'hold', 'C', '+2250700000000', 'c@example.invalid', 'XOF', 20000, 6000, '{}', '[]', now() + interval '1 hour') returning id into h;
  insert into public.payments (studio_id, booking_id, provider, amount_minor, currency, provider_ref) values (s, h, 'manual', 6000, 'XOF', 'buffer-test') returning id into p;
  insert into public.bookings (studio_id, room_id, during, status, guest_name, guest_phone, guest_email, currency, total_minor, deposit_minor, price_snapshot, refund_rule_snapshot)
  values (s, r, tstzrange(t0 + interval '8 hours', t0 + interval '9 hours'), 'confirmed', 'D', '+2250700000000', 'd@example.invalid', 'XOF', 20000, 6000, '{}', '[]');

  update public.studios set buffer_minutes = 30 where id = s;

  perform set_config('request.jwt.claims', json_build_object('sub', u, 'role', 'authenticated')::text, true);
  execute 'set local role authenticated';
  begin res := concat(res, 'approve:', public.approve_request(req), ' ');
    exception when others then res := concat(res, 'approve:', sqlerrm, ' '); end;
  execute 'reset role';
  begin res := concat(res, 'paid:', public.apply_payment_success(p, 'TX', 'wave', null), ' ');
    exception when others then res := concat(res, 'paid:', sqlerrm, ' '); end;
  res := concat(res, 'refunds:', (select count(*) from public.refunds where studio_id = s), ' ');
  begin update public.bookings set reminder_sent_at = now() where id = req; res := concat(res, 'reminder:ok ');
    exception when others then res := concat(res, 'reminder:', sqlerrm, ' '); end;

  -- The new pause applies to new bookings, and to one that moves.
  insert into public.bookings (studio_id, room_id, during, status, guest_name, guest_phone, guest_email, currency, total_minor, deposit_minor, price_snapshot, refund_rule_snapshot)
  values (s, r, tstzrange(t0 + interval '1 day', t0 + interval '25 hours'), 'confirmed', 'E', '+2250700000000', 'e@example.invalid', 'XOF', 20000, 6000, '{}', '[]') returning id into b;
  res := concat(res, 'new_booking:', (select upper(occupied) = t0 + interval '25 hours 30 minutes' from public.bookings where id = b), ' ');
  update public.bookings set during = tstzrange(t0 + interval '2 days', t0 + interval '49 hours') where id = b;
  res := concat(res, 'moved:', (select occupied = tstzrange(t0 + interval '2 days', t0 + interval '49 hours 30 minutes') from public.bookings where id = b), ' ');

  -- Staff can't free a slot by writing occupied themselves.
  select occupied into before from public.bookings where id = b;
  execute 'set local role authenticated';
  begin update public.bookings set occupied = 'empty' where id = b;
    exception when others then null; end;
  execute 'reset role';
  res := concat(res, 'staff_occupied:', case when (select occupied from public.bookings where id = b) = before then 'kept' else 'CHANGED' end);

  raise exception 'RESULT %', res;
end $$;
