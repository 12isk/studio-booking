-- The platform admin's rights and log, suspended studios, and cancelled codes (v13_platform_admin, v13_passkey_after_code, v14_code_confirmed_at).
-- Uses its own users and studios. Run against any database (e.g. Supabase SQL editor or the MCP).
-- Everything rolls back: the block always ends by raising RESULT with the outcomes.
-- concat() keeps a NULL visible as an empty value instead of wiping RESULT.
-- Expected:
--   state:none/needs_code/ok
--   passkey_code_not_recorded:needs_code aal1_confirms:denied stranger_confirms:denied
--   passkey_added_during_setup:needs_code passkey_alone:ok passkey_after_another_code:ok passkey_after_new_phone:needs_code passkey_reads_other_studio:1 password_with_passkey_on_file:needs_code
--   passkey_no_phone_code:needs_code passkey_unverified_code:needs_code passkey_older_than_code:needs_code no_amr:needs_code
--   aal1_reads_other_studio:0 aal1_updates_other:0 aal1_functions:denied stranger_functions:denied
--   aal1_member_keeps_own_studio:ok aal2_reads_other_studio:1
--   visit_twice:1_row visit_after_1h:2_rows
--   suspend_draft:not_live suspend_blank:reason_required suspend_live:suspended owner_reopens:refused
--   suspended_anon:1+1+1+1 busy_ranges:0 never_live_suspended_anon:0
--   online_hold_suspended:studio_closed online_hold_live:ok manual_suspended:ok
--   hold_then_suspend_then_pay:confirmed guest_cancel_suspended:ok
--   reopen:live reopen_without_payments:payments_not_connected reopen_live:not_suspended
--   code:created_and_logged cancel_free:expired link_after_cancel:invite_expired cancel_claimed:code_used
--   list:live/1/1 log_entries:suspend+visit
--   log_direct_read:denied log_direct_write:denied anon_functions:denied
create or replace function pg_temp.mk_user(mail text) returns uuid language plpgsql as $f$
declare u uuid := gen_random_uuid();
begin
  insert into auth.users (id, email, aud, role) values (u, mail, 'authenticated', 'authenticated');
  return u;
end $f$;

-- The claims of a session: how strong it is (aal) and how the person signed in (amr). method null = no amr claim.
create or replace function pg_temp.act_as(u uuid, aal text default 'aal1', method text default 'password')
returns void language plpgsql as $f$
begin
  perform set_config('request.jwt.claims', (jsonb_build_object('sub', u, 'role', 'authenticated', 'aal', aal)
    || case when method is null then '{}' else jsonb_build_object('amr',
         jsonb_build_array(jsonb_build_object('method', method, 'timestamp', 1))) end)::text, true);
end $f$;

create or replace function pg_temp.mk_factor(u uuid, st text, at timestamptz) returns void language sql as $f$
  insert into auth.mfa_factors (id, user_id, factor_type, status, created_at, updated_at)
  values (gen_random_uuid(), u, 'totp', st::auth.factor_status, at, at);
$f$;
create or replace function pg_temp.mk_passkey(u uuid, at timestamptz) returns void language sql as $f$
  insert into auth.webauthn_credentials (user_id, credential_id, public_key, created_at)
  values (u, convert_to(gen_random_uuid()::text, 'UTF8'), 'x', at);
$f$;

create or replace function pg_temp.mk_studio(p_slug text, st public.studio_status, live_at timestamptz) returns uuid
language plpgsql as $f$
declare s uuid; r uuid;
begin
  insert into public.studios (slug, name, country, currency, timezone, booking_mode)
  values (p_slug, p_slug, 'CI', 'XOF', 'Africa/Abidjan', 'instant') returning id into s;
  insert into public.rooms (studio_id, name) values (s, 'R') returning id into r;
  insert into public.offerings (studio_id, kind, name, price_minor) values (s, 'hourly', 'H', 10000);
  insert into public.opening_hours (studio_id, weekday, start_minute, end_minute) values (s, 1, 600, 1200);
  insert into public.payment_accounts (studio_id, provider, stripe_account_id, stripe_livemode, charges_enabled)
  values (s, 'stripe', 'acct_' || p_slug, false, true);
  if st = 'live' then update public.studios set status = 'live' where id = s; end if;
  if st = 'suspended' then update public.studios set status = 'suspended', went_live_at = live_at where id = s; end if;
  return s;
end $f$;

create or replace function pg_temp.mk_booking(s uuid, h int, st public.booking_status, src text) returns uuid
language plpgsql as $f$
declare b uuid; t timestamptz := now() + make_interval(hours => h);
begin
  insert into public.bookings (studio_id, room_id, during, status, source, guest_name, guest_phone, guest_email,
                               currency, total_minor, deposit_minor, price_snapshot, refund_rule_snapshot, hold_expires_at)
  select s, r.id, tstzrange(t, t + interval '1 hour'), st, src, 'G', '+2250700000000', 'g@example.invalid', 'XOF',
         10000, 3000, '{}', '[]', case when st = 'hold' then now() + interval '10 minutes' end
    from public.rooms r where r.studio_id = s returning id into b;
  return b;
end $f$;

-- 'ok', or the error's message ('denied' for a missing right).
create or replace function pg_temp.try(q text) returns text language plpgsql as $f$
begin
  execute q; return 'ok';
exception when insufficient_privilege then return 'denied';
          when others then return sqlerrm;
end $f$;

do $$
declare
  res text := ''; v text; v2 text; n int; n2 int; n3 int; n4 int;
  adm uuid := pg_temp.mk_user('padm-admin@example.invalid');
  own uuid := pg_temp.mk_user('padm-owner@example.invalid');
  pk  uuid := pg_temp.mk_user('padm-passkey@example.invalid');
  s_mine uuid; s_draft uuid; s_live uuid; s_never uuid; s_nopay uuid;
  b uuid; b2 uuid; p uuid; c uuid; c2 uuid;
begin
  s_mine  := pg_temp.mk_studio('padm-mine', 'draft', null);
  s_draft := pg_temp.mk_studio('padm-draft', 'draft', null);
  s_live  := pg_temp.mk_studio('padm-live', 'live', null);
  s_never := pg_temp.mk_studio('padm-never', 'suspended', null);
  s_nopay := pg_temp.mk_studio('padm-nopay', 'suspended', now() - interval '9 days');
  update public.payment_accounts set charges_enabled = false where studio_id = s_nopay;
  insert into public.studio_members (studio_id, user_id, role)
  values (s_mine, adm, 'owner'), (s_live, own, 'owner'), (s_draft, own, 'owner');
  insert into public.platform_admins values (adm), (pk);

  -- Who is an admin, and with which session
  perform pg_temp.act_as(own, 'aal2', 'totp');  v := public.admin_state();
  perform pg_temp.act_as(adm);                  v := v || '/' || public.admin_state();
  perform pg_temp.act_as(adm, 'aal2', 'totp');  v := v || '/' || public.admin_state();
  res := concat(res, 'state:', v, ' ');

  -- A passkey opens the admin alone, unless it could have been added without the phone code
  perform pg_temp.act_as(pk, 'aal1', 'passkey');
  perform pg_temp.mk_passkey(pk, now() - interval '1 day');
  v := public.admin_state();
  perform pg_temp.mk_factor(pk, 'unverified', now() - interval '3 days');
  v2 := public.admin_state();
  update auth.mfa_factors set status = 'verified' where user_id = pk;
  res := concat(res, 'passkey_code_not_recorded:', public.admin_state(), ' ');
  res := concat(res, 'aal1_confirms:', pg_temp.try('select public.admin_code_confirmed()'), ' ');
  perform pg_temp.act_as(own, 'aal2', 'totp');
  res := concat(res, 'stranger_confirms:', pg_temp.try('select public.admin_code_confirmed()'), ' ');
  -- The code is confirmed now, after the passkey was added
  perform pg_temp.act_as(pk, 'aal2', 'totp');
  perform public.admin_code_confirmed();
  perform pg_temp.act_as(pk, 'aal1', 'passkey');
  res := concat(res, 'passkey_added_during_setup:', public.admin_state(), ' ');
  update public.platform_admins set code_confirmed_at = now() - interval '2 days' where user_id = pk;
  res := concat(res, 'passkey_alone:', public.admin_state(), ' ');
  -- Every code entry moves the factor's updated_at, and must not switch the passkey off
  update auth.mfa_factors set updated_at = now(), last_challenged_at = now() where user_id = pk;
  perform pg_temp.act_as(pk, 'aal2', 'totp');
  perform public.admin_code_confirmed();
  perform pg_temp.act_as(pk, 'aal1', 'passkey');
  res := concat(res, 'passkey_after_another_code:', public.admin_state(), ' ');
  execute 'set local role authenticated';
  select count(*) into n from public.studios where id = s_draft;
  execute 'reset role';
  res := concat(res, 'passkey_reads_other_studio:', n, ' ');
  perform pg_temp.act_as(pk, 'aal1', 'password');
  res := concat(res, 'password_with_passkey_on_file:', public.admin_state(), ' ');
  res := concat(res, 'passkey_no_phone_code:', v, ' passkey_unverified_code:', v2, ' ');
  perform pg_temp.act_as(pk, 'aal1', 'passkey');
  perform pg_temp.mk_passkey(pk, now() - interval '5 days');
  res := concat(res, 'passkey_older_than_code:', public.admin_state(), ' ');
  perform pg_temp.act_as(pk, 'aal1', null);
  res := concat(res, 'no_amr:', public.admin_state(), ' ');
  -- A lost phone: the passkeys from before the new code stop opening the admin, before and after it is recorded
  delete from auth.webauthn_credentials where user_id = pk and created_at < now() - interval '2 days';
  delete from auth.mfa_factors where user_id = pk;
  perform pg_temp.mk_factor(pk, 'verified', now() - interval '3 days');
  perform pg_temp.act_as(pk, 'aal1', 'passkey');
  v := public.admin_state();
  perform pg_temp.act_as(pk, 'aal2', 'totp');
  perform public.admin_code_confirmed();
  perform pg_temp.act_as(pk, 'aal1', 'passkey');
  res := concat(res, 'passkey_after_new_phone:', case when v = public.admin_state() then v else 'BAD' end, ' ');

  -- A stolen password: the session is aal1
  perform pg_temp.act_as(adm);
  execute 'set local role authenticated';
  select count(*) into n from public.studios where id = s_draft;
  update public.studios set name = 'HACKED' where id in (s_draft, s_live);
  get diagnostics n2 = row_count;
  select count(*) into n3 from public.studios where id = s_mine;
  v := '';
  foreach v2 in array array['select * from public.admin_studios()', 'select * from public.admin_codes()',
      format('select * from public.admin_log_entries(%L)', s_live), format('select public.admin_note_visit(%L)', s_live),
      format('select public.admin_suspend_studio(%L, ''x y z'')', s_live), format('select public.admin_reopen_studio(%L)', s_nopay),
      'select public.admin_create_code(''x'')', format('select public.admin_cancel_code(%L)', gen_random_uuid())] loop
    if pg_temp.try(v2) <> 'denied' then v := v || v2 || ' '; end if;
  end loop;
  res := concat(res, 'aal1_reads_other_studio:', n, ' aal1_updates_other:', n2, ' aal1_functions:', coalesce(nullif(v, ''), 'denied'), ' ');
  perform pg_temp.act_as(own, 'aal2', 'totp');
  v := '';
  foreach v2 in array array['select * from public.admin_studios()', 'select * from public.admin_codes()',
      format('select * from public.admin_log_entries(%L)', s_live), format('select public.admin_note_visit(%L)', s_live),
      format('select public.admin_suspend_studio(%L, ''x y z'')', s_live), format('select public.admin_reopen_studio(%L)', s_nopay),
      'select public.admin_create_code(''x'')', format('select public.admin_cancel_code(%L)', gen_random_uuid())] loop
    if pg_temp.try(v2) <> 'denied' then v := v || v2 || ' '; end if;
  end loop;
  res := concat(res, 'stranger_functions:', coalesce(nullif(v, ''), 'denied'), ' ');
  res := concat(res, 'aal1_member_keeps_own_studio:', case n3 when 1 then 'ok' else 'LOST' end, ' ');
  perform pg_temp.act_as(adm, 'aal2', 'totp');
  select count(*) into n from public.studios where id = s_draft;
  res := concat(res, 'aal2_reads_other_studio:', n, ' ');

  -- Visits: one line an hour
  perform public.admin_note_visit(s_live);
  perform public.admin_note_visit(s_live);
  execute 'reset role';
  select count(*) into n from public.admin_log where studio_id = s_live and action = 'visit' and admin_id = adm;
  update public.admin_log set created_at = now() - interval '61 minutes' where studio_id = s_live;
  execute 'set local role authenticated';
  perform public.admin_note_visit(s_live);
  execute 'reset role';
  select count(*) into n2 from public.admin_log where studio_id = s_live and action = 'visit';
  res := concat(res, 'visit_twice:', n, '_row visit_after_1h:', n2, '_rows ');

  -- Suspending
  b  := pg_temp.mk_booking(s_live, 30, 'hold', 'online');
  res := concat(res, 'suspend_draft:', pg_temp.try(format('select public.admin_suspend_studio(%L, ''some reason'')', s_draft)), ' ');
  res := concat(res, 'suspend_blank:', pg_temp.try(format('select public.admin_suspend_studio(%L, ''  '')', s_live)), ' ');
  execute 'set local role authenticated';
  perform public.admin_suspend_studio(s_live, 'unpaid');
  execute 'reset role';
  res := concat(res, 'suspend_live:', (select status from public.studios where id = s_live), ' ');
  perform pg_temp.act_as(own);
  execute 'set local role authenticated';
  v := pg_temp.try(format('update public.studios set status = ''live'' where id = %L', s_live));
  execute 'reset role';
  res := concat(res, 'owner_reopens:', case v when 'suspension_admin_only' then 'refused' else v end, ' ');

  -- What guests still see
  perform set_config('request.jwt.claims', '{"role":"anon"}', true);
  execute 'set local role anon';
  select count(*) into n  from public.studios where id = s_live;
  select count(*) into n2 from public.rooms where studio_id = s_live;
  select count(*) into n3 from public.offerings where studio_id = s_live;
  select count(*) into n4 from public.opening_hours where studio_id = s_live;
  res := concat(res, 'suspended_anon:', n, '+', n2, '+', n3, '+', n4, ' ');
  select count(*) into n  from public.busy_ranges(s_live, now(), now() + interval '10 days');
  select (select count(*) from public.studios where id = s_never) + (select count(*) from public.rooms where studio_id = s_never) into n2;
  execute 'reset role';
  res := concat(res, 'busy_ranges:', n, ' never_live_suspended_anon:', n2, ' ');

  -- New bookings
  begin perform pg_temp.mk_booking(s_live, 40, 'hold', 'online'); v := 'ALLOWED'; exception when others then v := sqlerrm; end;
  res := concat(res, 'online_hold_suspended:', v, ' ');
  update public.studios set status = 'live' where id = s_mine;
  begin perform pg_temp.mk_booking(s_mine, 40, 'hold', 'online'); v := 'ok'; exception when others then v := sqlerrm; end;
  res := concat(res, 'online_hold_live:', v, ' ');
  perform pg_temp.act_as(own);
  execute 'set local role authenticated';
  begin b2 := pg_temp.mk_booking(s_live, 50, 'confirmed', 'manual'); v := 'ok'; exception when others then v := sqlerrm; end;
  execute 'reset role';
  res := concat(res, 'manual_suspended:', v, ' ');

  -- A guest who was paying, and a guest who cancels
  insert into public.payments (studio_id, booking_id, provider, amount_minor, currency, provider_ref)
  values (s_live, b, 'manual', 3000, 'XOF', 'padm-ref') returning id into p;
  res := concat(res, 'hold_then_suspend_then_pay:', public.apply_payment_success(p, null, 'wave', null), ' ');
  perform public.cancel_booking_by_client(b, s_live, '+2250700000000');
  res := concat(res, 'guest_cancel_suspended:',
    (select case status when 'cancelled_by_client' then 'ok' else status::text end from public.bookings where id = b), ' ');

  -- The list, seen while suspended work is still there
  perform pg_temp.act_as(adm, 'aal2', 'totp');
  execute 'set local role authenticated';
  perform public.admin_reopen_studio(s_live);
  res := concat(res, 'reopen:', (select status from public.studios where id = s_live), ' ');
  res := concat(res, 'reopen_without_payments:', pg_temp.try(format('select public.admin_reopen_studio(%L)', s_nopay)), ' ');
  res := concat(res, 'reopen_live:', pg_temp.try(format('select public.admin_reopen_studio(%L)', s_live)), ' ');

  -- Codes
  v := public.admin_create_code('padm note');
  select id into c from public.admin_codes() where code = v and note = 'padm note' and not claimed and studio_slug is null;
  execute 'reset role';
  select count(*) into n from public.admin_log where action = 'create_code' and detail = 'padm note' and admin_id = adm;
  res := concat(res, 'code:', case when c is not null and n = 1 then 'created_and_logged' else 'BAD' end, ' ');
  perform public.begin_signup(v, 'padm-owner@example.invalid', 'padm-hash');
  v2 := public.create_signup_code('padm claimed');
  update public.signup_codes set claimed_by = own where code = v2 returning id into c2;
  execute 'set local role authenticated';
  perform public.admin_cancel_code(c);
  v2 := pg_temp.try(format('select public.admin_cancel_code(%L)', c2));
  execute 'reset role';
  res := concat(res, 'cancel_free:', (select case when expires_at <= now() then 'expired' else 'STILL_OPEN' end from public.signup_codes where id = c), ' ');
  begin perform public.accept_invitation('padm-hash', own); v := 'ALLOWED'; exception when others then v := sqlerrm; end;
  res := concat(res, 'link_after_cancel:', v, ' cancel_claimed:', v2, ' ');

  -- The list and the log. b2 is the only booking still to come; one refund is late.
  insert into public.refunds (studio_id, booking_id, payment_id, amount_minor, reason, status, created_at)
  values (s_live, b, p, 100, 'manual', 'manual_required', now() - interval '73 hours');
  execute 'set local role authenticated';
  res := concat(res, 'list:', (select concat_ws('/', status, upcoming, overdue_refunds) from public.admin_studios()
                                where id = s_live and owner_emails = array['padm-owner@example.invalid'] and last_booking_at is not null), ' ');
  select string_agg(distinct action, '+' order by action) into v from public.admin_log_entries(s_live)
   where admin_email = 'padm-admin@example.invalid' and action <> 'reopen' and (action <> 'suspend' or detail = 'unpaid');
  res := concat(res, 'log_entries:', v, ' ');
  res := concat(res, 'log_direct_read:', pg_temp.try('select * from public.admin_log'), ' ');
  res := concat(res, 'log_direct_write:', pg_temp.try('delete from public.admin_log'), ' ');
  execute 'reset role';
  perform set_config('request.jwt.claims', '{"role":"anon"}', true);
  execute 'set local role anon';
  res := concat(res, 'anon_functions:', case when pg_temp.try('select public.admin_state()') = 'denied'
    and pg_temp.try('select * from public.admin_studios()') = 'denied' then 'denied' else 'ALLOWED' end);
  execute 'reset role';

  raise exception 'RESULT %', res;
end $$;
