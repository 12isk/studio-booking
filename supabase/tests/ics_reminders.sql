-- Calendar feed tokens and reminder bookkeeping (week 4C).
-- Uses its own studio. Run against any database (e.g. Supabase SQL editor or the MCP).
-- Everything rolls back: the block always ends by raising RESULT with the outcomes.
-- Fixtures sit in 2027 so real bookings never fall in the candidate window.
-- Expected:
--   cols:t/t/t
--   regen:changed other_kept:t outsider:not_allowed
--   staff_stamp_reminder:ok candidates:2 confirmed_at:t

create or replace function pg_temp.mk(s uuid, r uuid, t timestamptz, st public.booking_status) returns uuid
language plpgsql as $f$
declare b uuid;
begin
  insert into public.bookings (studio_id, room_id, during, status, guest_name, guest_phone, guest_email, currency,
                               total_minor, deposit_minor, price_snapshot, refund_rule_snapshot)
  values (s, r, tstzrange(t, t + interval '15 minutes'), st, 'G', '+2250712345678', 'g@example.invalid', 'XOF',
          20000, 6000, '{}', '{}')
  returning id into b;
  return b;
end $f$;

do $$
declare
  s uuid; r2 uuid;
  staff_u uuid := gen_random_uuid();
  other_u uuid := gen_random_uuid();
  out_u   uuid := gen_random_uuid();
  t0 timestamptz := '2027-05-01 08:00+00';
  old_tok uuid; new_tok uuid; other_tok uuid;
  c23 uuid; c90 uuid; c25 uuid; cst uuid; cpend uuid; c7 uuid;
  res text := '';
  n int;
begin
  res := concat(res, 'cols:',
    exists (select 1 from information_schema.columns where table_schema = 'public' and table_name = 'bookings' and column_name = 'reminder_2h_sent_at'), '/',
    exists (select 1 from information_schema.columns where table_schema = 'public' and table_name = 'bookings' and column_name = 'expiry_notified_at'), '/',
    exists (select 1 from information_schema.columns where table_schema = 'public' and table_name = 'studios' and column_name = 'digest_sent_on'), ' ');

  insert into public.studios (slug, name, country, currency, timezone)
  values ('ics-sql-test', 'SQL test', 'CI', 'XOF', 'Africa/Abidjan') returning id into s;
  insert into public.rooms (studio_id, name) values (s, 'R') returning id into r2;
  insert into auth.users (id, email, aud, role) values
    (staff_u, 'icsstaff@example.invalid', 'authenticated', 'authenticated'),
    (other_u, 'icsother@example.invalid', 'authenticated', 'authenticated'),
    (out_u,   'icsout@example.invalid',   'authenticated', 'authenticated');
  insert into public.studio_members (studio_id, user_id, role) values (s, staff_u, 'staff'), (s, other_u, 'staff');
  select ics_token into old_tok   from public.studio_members where studio_id = s and user_id = staff_u;
  select ics_token into other_tok from public.studio_members where studio_id = s and user_id = other_u;

  -- Regenerate as the staff member
  perform set_config('request.jwt.claims', json_build_object('sub', staff_u, 'role', 'authenticated')::text, true);
  execute 'set local role authenticated';
  begin new_tok := public.regenerate_ics_token(s);
    exception when others then new_tok := null; res := concat(res, 'regen_err:', sqlerrm, ' '); end;
  execute 'reset role';
  res := concat(res, 'regen:', case when new_tok is not null and new_tok <> old_tok
    and (select ics_token from public.studio_members where studio_id = s and user_id = staff_u) = new_tok
    then 'changed' else 'same' end, ' ');
  res := concat(res, 'other_kept:',
    (select ics_token from public.studio_members where studio_id = s and user_id = other_u) = other_tok, ' ');

  perform set_config('request.jwt.claims', json_build_object('sub', out_u, 'role', 'authenticated')::text, true);
  execute 'set local role authenticated';
  begin perform public.regenerate_ics_token(s); res := concat(res, 'outsider:allowed ');
    exception when others then res := concat(res, 'outsider:', sqlerrm, ' '); end;
  execute 'reset role';

  -- Reminder candidates
  c23   := pg_temp.mk(s, r2, t0 + interval '23 hours', 'confirmed');
  c90   := pg_temp.mk(s, r2, t0 + interval '90 minutes', 'confirmed');
  c25   := pg_temp.mk(s, r2, t0 + interval '25 hours', 'confirmed');
  cst   := pg_temp.mk(s, r2, t0 + interval '5 hours', 'confirmed');
  cpend := pg_temp.mk(s, r2, t0 + interval '3 hours', 'pending_approval');
  update public.bookings set reminder_sent_at = now(), reminder_2h_sent_at = now() where id = cst;
  -- 24 h reminder done, 2 h one not due yet: must not take a batch slot
  c7    := pg_temp.mk(s, r2, t0 + interval '7 hours', 'confirmed');
  update public.bookings set reminder_sent_at = now() where id = c7;
  update public.bookings set confirmed_at = '2027-04-30 10:00+00' where id = c23;

  -- Staff touching the stamp is not blocked by the guard triggers
  perform set_config('request.jwt.claims', json_build_object('sub', staff_u, 'role', 'authenticated')::text, true);
  execute 'set local role authenticated';
  begin
    update public.bookings set reminder_2h_sent_at = null where id = c23;
    get diagnostics n = row_count;
    res := concat(res, 'staff_stamp_reminder:', case when n = 1 then 'ok' else 'rows' || n end, ' ');
  exception when others then res := concat(res, 'staff_stamp_reminder:', sqlerrm, ' '); end;
  execute 'reset role';

  select count(*) into n from public.due_reminder_candidates(t0, 50) c where c.studio_id = s;
  res := concat(res, 'candidates:', n, ' ');
  res := concat(res, 'confirmed_at:',
    (select c.confirmed_at = '2027-04-30 10:00+00' from public.due_reminder_candidates(t0, 50) c where c.id = c23));

  raise exception 'RESULT %', res;
end $$;
