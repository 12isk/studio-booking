-- Guest lookup codes, guest cancellation with the tiered refund rule, and delete-my-data.
-- Uses its own studio. Run against any database (e.g. Supabase SQL editor or the MCP).
-- Everything rolls back: the block always ends by raising RESULT with the outcomes.
-- concat() keeps a NULL visible as an empty value instead of wiping RESULT.
-- now() is the transaction start, so "exactly 48 h before" below is exact.
-- Expected:
--   pct:100/100/50/50/0/0 bad_rule:0
--   pending:manual_required/6000 c48:manual_required/6000 c47:manual_required/3000 c23:succeeded/0
--   again:not_cancellable started:started wrong_phone:not_found wrong_studio:not_found hold:not_cancellable
--   fallback:manual_required/3000 stripe:pending
--   code_wrong:wrong code_ok:ok session:true code_reuse:expired
--   lock:wrong/wrong/wrong/wrong/locked right_after_lock:locked old_code:expired
--   full_refund_compat:manual_required/6000
--   forget_upcoming:has_upcoming forget_refund:refund_open forget_ok:ok anon:Client supprimé/null/null/null
--   payer_phone:null email_log_left:0 codes_left:0 other_studio_kept:true
--   forget_cleared:null/null forget_en:Deleted client global_cap:false
--   rule_bad:check/check/check/check snapshot_bad:check snapshot_empty:ok
--   cap:true/true/true/false mixed_case_log_left:0

-- A booking with a succeeded payment (inserted directly: the guard triggers only apply to dashboard users).
create or replace function pg_temp.mk(s uuid, r uuid, t timestamptz, st public.booking_status, phone text,
                                      prov public.payment_provider, snap jsonb) returns uuid
language plpgsql as $f$
declare b uuid; ref text;
begin
  insert into public.bookings (studio_id, room_id, during, status, guest_name, guest_phone, guest_email, currency,
                               total_minor, deposit_minor, price_snapshot, refund_rule_snapshot, hold_expires_at)
  values (s, r, tstzrange(t, t + interval '15 minutes'), st, 'G', phone, 'g@example.invalid', 'XOF',
          20000, 6000, '{}', snap, case when st = 'hold' then now() + interval '1 hour' end)
  returning id, reference into b, ref;
  if prov is not null then
    insert into public.payments (studio_id, booking_id, provider, status, amount_minor, currency, provider_ref,
                                 payer_phone, succeeded_at)
    values (s, b, prov, 'succeeded', 6000, 'XOF', ref, phone, now());
  end if;
  return b;
end $f$;

create or replace function pg_temp.cancel(b uuid, s uuid, phone text) returns text
language plpgsql as $f$
begin
  return public.cancel_booking_by_client(b, s, phone);
exception when others then return sqlerrm;
end $f$;

create or replace function pg_temp.refund(b uuid) returns text
language sql as $f$
  select coalesce((select status || '/' || amount_minor from public.refunds
                    where booking_id = b and reason = 'client_cancel'), 'no_row');
$f$;

create or replace function pg_temp.h(id uuid, code text) returns text
language sql as $f$ select encode(sha256(convert_to(id::text || ':' || code, 'UTF8')), 'hex') $f$;

do $$
declare
  s uuid; r1 uuid; r2 uuid;
  s2 uuid; r3 uuid;
  rule jsonb := '{"tiers":[{"hours_before":48,"percent":100},{"hours_before":24,"percent":50},{"hours_before":0,"percent":0}]}';
  ph text := '+2250712345678';
  b_pend uuid; b48 uuid; b47 uuid; b23 uuid; b_start uuid; b_hold uuid; b_fb uuid; b_str uuid; b_req uuid;
  b_up uuid; b_ref uuid; b_f1 uuid; b_f2 uuid; b_other uuid;
  lc uuid;
  out text; bad text;
  res text := '';
  n int;
begin
  insert into public.studios (slug, name, country, currency, timezone, refund_rule, booking_mode)
  values ('guest-cancel-main', 'SQL test', 'CI', 'XOF', 'Africa/Abidjan', rule, 'instant') returning id into s;
  insert into public.rooms (studio_id, name) values (s, 'R1') returning id into r1;
  insert into public.rooms (studio_id, name) values (s, 'R2') returning id into r2;

  -- Pure rule
  res := concat(res, 'pct:' || public.refund_percent(rule, 72) || '/' || public.refund_percent(rule, 48) || '/'
             || public.refund_percent(rule, 47.99) || '/' || public.refund_percent(rule, 24) || '/'
             || public.refund_percent(rule, 23.99) || '/' || public.refund_percent(rule, 0) || ' ');
  res := concat(res, 'bad_rule:' || public.refund_percent('{}', 72) || ' ');

  -- Cancellations
  b_pend  := pg_temp.mk(s, r2, now() + interval '2 hours', 'pending_approval', ph, 'manual', rule);
  b48     := pg_temp.mk(s, r2, now() + interval '48 hours', 'confirmed', ph, 'manual', rule);
  b47     := pg_temp.mk(s, r1, now() + interval '47 hours 59 minutes', 'confirmed', ph, 'manual', rule);
  b23     := pg_temp.mk(s, r2, now() + interval '23 hours', 'confirmed', ph, 'manual', rule);
  b_start := pg_temp.mk(s, r2, now() - interval '1 hour', 'confirmed', ph, 'manual', rule);
  b_hold  := pg_temp.mk(s, r2, now() + interval '5 hours', 'hold', ph, null, rule);
  b_fb    := pg_temp.mk(s, r2, now() + interval '30 hours', 'confirmed', ph, 'manual', '[]');
  b_str   := pg_temp.mk(s, r2, now() + interval '72 hours', 'confirmed', ph, 'stripe', rule);

  perform pg_temp.cancel(b_pend, s, ph); res := concat(res, 'pending:' || pg_temp.refund(b_pend) || ' ');
  perform pg_temp.cancel(b48, s, ph);    res := concat(res, 'c48:' || pg_temp.refund(b48) || ' ');
  perform pg_temp.cancel(b47, s, ph);    res := concat(res, 'c47:' || pg_temp.refund(b47) || ' ');
  perform pg_temp.cancel(b23, s, ph);    res := concat(res, 'c23:' || pg_temp.refund(b23) || ' ');
  res := concat(res, 'again:' || pg_temp.cancel(b48, s, ph) || ' ');
  res := concat(res, 'started:' || pg_temp.cancel(b_start, s, ph) || ' ');
  res := concat(res, 'wrong_phone:' || pg_temp.cancel(b_fb, s, '+2250799999999') || ' ');
  res := concat(res, 'wrong_studio:' || pg_temp.cancel(b_fb, gen_random_uuid(), ph) || ' ');
  res := concat(res, 'hold:' || pg_temp.cancel(b_hold, s, ph) || ' ');
  perform pg_temp.cancel(b_fb, s, ph);   res := concat(res, 'fallback:' || pg_temp.refund(b_fb) || ' ');
  res := concat(res, 'stripe:' || pg_temp.cancel(b_str, s, ph) || ' ');

  -- Codes
  insert into public.lookup_codes (studio_id, phone, code_hash, expires_at)
  values (s, ph, 'x', now() + interval '10 minutes') returning id into lc;
  update public.lookup_codes set code_hash = pg_temp.h(lc, '123456') where id = lc;
  res := concat(res, 'code_wrong:' || public.verify_lookup_code(lc, pg_temp.h(lc, '654321'), 'sess1') || ' ');
  res := concat(res, 'code_ok:' || public.verify_lookup_code(lc, pg_temp.h(lc, '123456'), 'sess1') || ' ');
  res := concat(res, 'session:' || (select session_hash = 'sess1' and session_expires_at > now() from public.lookup_codes where id = lc) || ' ');
  res := concat(res, 'code_reuse:' || public.verify_lookup_code(lc, pg_temp.h(lc, '123456'), 'sess2') || ' ');

  insert into public.lookup_codes (studio_id, phone, code_hash, expires_at)
  values (s, ph, 'x', now() + interval '10 minutes') returning id into lc;
  update public.lookup_codes set code_hash = pg_temp.h(lc, '123456') where id = lc;
  out := '';
  for n in 1..5 loop
    out := out || public.verify_lookup_code(lc, pg_temp.h(lc, '000000'), 'sess3') || case when n < 5 then '/' else '' end;
  end loop;
  res := concat(res, 'lock:' || out || ' ');
  res := concat(res, 'right_after_lock:' || public.verify_lookup_code(lc, pg_temp.h(lc, '123456'), 'sess3') || ' ');

  insert into public.lookup_codes (studio_id, phone, code_hash, expires_at)
  values (s, ph, 'x', now() - interval '1 minute') returning id into lc;
  update public.lookup_codes set code_hash = pg_temp.h(lc, '123456') where id = lc;
  res := concat(res, 'old_code:' || public.verify_lookup_code(lc, pg_temp.h(lc, '123456'), 'sess4') || ' ');

  -- Plan A path still refunds in full
  b_req := pg_temp.mk(s, r2, now() + interval '96 hours', 'pending_approval', '+2250700000002', 'manual', rule);
  out := public.queue_full_refund(b_req, 'declined');  -- own statement: a sub-select in the same one can't see the insert
  res := concat(res, 'full_refund_compat:' || out || '/'
             || (select amount_minor from public.refunds where booking_id = b_req) || ' ');

  -- Delete my data
  b_up := pg_temp.mk(s, r2, now() + interval '120 hours', 'confirmed', '+2250711111111', 'manual', rule);
  res := concat(res, 'forget_upcoming:' || public.forget_guest(s, '+2250711111111') || ' ');

  b_ref := pg_temp.mk(s, r2, now() - interval '48 hours', 'cancelled_by_studio', '+2250722222222', 'manual', rule);
  perform public.queue_full_refund(b_ref, 'studio_cancel');
  res := concat(res, 'forget_refund:' || public.forget_guest(s, '+2250722222222') || ' ');

  b_f1 := pg_temp.mk(s, r2, now() - interval '72 hours', 'completed', '+2250733333333', 'manual', rule);
  b_f2 := pg_temp.mk(s, r2, now() - interval '96 hours', 'expired', '+2250733333333', null, rule);
  update public.bookings set guest_email = 'forget@example.invalid', guest_note = 'note' where id in (b_f1, b_f2);
  update public.bookings set cancel_reason = 'Appel de G au +2250733333333' where id = b_f2;
  insert into public.refunds (studio_id, booking_id, payment_id, amount_minor, reason, status, manual_reference)
  select s, b_f1, id, 6000, 'studio_cancel', 'manual_done', 'Wave G +2250733333333' from public.payments where booking_id = b_f1;
  insert into public.email_log (studio_id, booking_id, kind, to_email) values (s, b_f1, 'booking_confirmed', 'forget@example.invalid');
  insert into public.email_log (studio_id, booking_id, kind, to_email) values (s, null, 'lookup_code', 'forget@example.invalid');
  insert into public.lookup_codes (studio_id, phone, code_hash, expires_at) values (s, '+2250733333333', 'x', now());

  insert into public.studios (slug, name, country, currency, timezone)
  values ('guest-cancel-test', 'Other', 'CI', 'XOF', 'Africa/Abidjan') returning id into s2;
  insert into public.rooms (studio_id, name) values (s2, 'R') returning id into r3;
  b_other := pg_temp.mk(s2, r3, now() - interval '72 hours', 'completed', '+2250733333333', 'manual', rule);

  res := concat(res, 'forget_ok:' || public.forget_guest(s, '+2250733333333') || ' ');
  res := concat(res, 'anon:' || (select guest_name || '/' || coalesce(guest_phone, 'null') || '/' || coalesce(guest_email, 'null')
                                   || '/' || coalesce(guest_note, 'null') from public.bookings where id = b_f1) || ' ');
  res := concat(res, 'payer_phone:' || coalesce((select payer_phone from public.payments where booking_id = b_f1), 'null') || ' ');
  res := concat(res, 'email_log_left:' || (select count(*) from public.email_log where studio_id = s and to_email = 'forget@example.invalid') || ' ');
  res := concat(res, 'codes_left:' || (select count(*) from public.lookup_codes where studio_id = s and phone = '+2250733333333') || ' ');
  res := concat(res, 'other_studio_kept:' || (select guest_phone = '+2250733333333' from public.bookings where id = b_other));

  res := concat(res, ' ');
  res := concat(res, 'forget_cleared:' || coalesce((select cancel_reason from public.bookings where id = b_f2), 'null') || '/'
             || coalesce((select manual_reference from public.refunds where booking_id = b_f1), 'null') || ' ');
  update public.studios set locale = 'en' where id = s2;
  perform public.forget_guest(s2, '+2250733333333');
  res := concat(res, 'forget_en:' || (select guest_name from public.bookings where id = b_other) || ' ');

  -- At most 10 codes per phone per hour across studios (s2 already has 10, so s refuses too)
  insert into public.lookup_codes (studio_id, phone, code_hash, expires_at)
  select s2, '+2250766666666', 'h', now() + interval '10 minutes' from generate_series(1, 10);
  res := concat(res, 'global_cap:' || public.issue_lookup_code(gen_random_uuid(), s, '+2250766666666', 'h', now() + interval '10 minutes') || ' ');

  -- Refund rules must be well formed, in the studio settings and in booking snapshots
  out := '';
  foreach bad in array array['{"tiers":[]}', '{"tiers":[{"hours_before":-1,"percent":50}]}',
                             '{"tiers":[{"hours_before":24,"percent":150}]}', '{"tiers":[{"hours_before":"x","percent":50}]}'] loop
    begin update public.studios set refund_rule = bad::jsonb where id = s2; out := out || 'ALLOWED/';
      exception when check_violation then out := out || 'check/'; when others then out := out || sqlerrm || '/'; end;
  end loop;
  res := concat(res, 'rule_bad:' || rtrim(out, '/') || ' ');
  begin perform pg_temp.mk(s2, r3, now() + interval '200 hours', 'confirmed', '+2250777777777', null, '{"tiers":[{"percent":50}]}');
    res := concat(res, 'snapshot_bad:ALLOWED ');
    exception when check_violation then res := concat(res, 'snapshot_bad:check ');
              when others then res := concat(res, 'snapshot_bad:' || sqlerrm || ' '); end;
  begin perform pg_temp.mk(s2, r3, now() + interval '210 hours', 'confirmed', '+2250777777777', null, '{}');
        perform pg_temp.mk(s2, r3, now() + interval '220 hours', 'confirmed', '+2250777777777', null, '[]');
    res := concat(res, 'snapshot_empty:ok ');
    exception when others then res := concat(res, 'snapshot_empty:' || sqlerrm || ' '); end;

  -- At most 3 codes per phone per studio per hour, decided under a lock (parallel requests can't all pass)
  out := '';
  for n in 1..4 loop
    out := out || public.issue_lookup_code(gen_random_uuid(), s, '+2250744444444', 'h', now() + interval '10 minutes')
               || case when n < 4 then '/' else '' end;
  end loop;
  res := concat(res, 'cap:' || out || ' ');

  -- Email log rows are found whatever the case of the address
  b_f1 := pg_temp.mk(s, r2, now() - interval '72 hours', 'completed', '+2250755555555', 'manual', rule);
  update public.bookings set guest_email = 'Mixed@Example.invalid' where id = b_f1;
  insert into public.email_log (studio_id, booking_id, kind, to_email) values (s, null, 'lookup_code', 'mixed@example.invalid');
  perform public.forget_guest(s, '+2250755555555');
  res := concat(res, 'mixed_case_log_left:' || (select count(*) from public.email_log where studio_id = s and lower(to_email) = 'mixed@example.invalid'));

  raise exception 'RESULT %', res;
end $$;
