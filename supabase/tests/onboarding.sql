-- Sign-up codes, invitations, studio creation, opening hours and the guards of v10_onboarding.
-- Uses its own users and studios. Run against any database (e.g. Supabase SQL editor or the MCP).
-- Everything rolls back: the block always ends by raising RESULT with the outcomes.
-- Expected:
--   code:ok lower_and_dashes:ok sixth_send:too_many wrong:invalid_code
--   accept:signup again:same other_user:code_used other_email:invite_other_email expired:invite_expired
--   member:staff owner_invited_as_staff:owner
--   create_ci:XOF/Africa/Abidjan/instant/image create_fr:EUR/Europe/Paris/request/image
--   second_without_code:no_code taken:slug_taken code_after_taken:still_free reserved:slug_reserved
--   hours:7 hours_empty:refused hours_by_staff:denied room_hours:kept
--   hide_booked:room_has_bookings hide_last_live:last_room hide_past_only:ok
--   slug_draft:changed slug_live:refused
--   anon_codes:denied owner_reads_invitations:denied team_by_staff:denied
create or replace function pg_temp.mk_user(mail text) returns uuid language plpgsql as $f$
declare u uuid := gen_random_uuid();
begin
  insert into auth.users (id, email, aud, role) values (u, mail, 'authenticated', 'authenticated');
  return u;
end $f$;

-- Signs the session in as u, for auth.uid() and RLS. The caller sets the role itself.
create or replace function pg_temp.act_as(u uuid) returns void language plpgsql as $f$
begin
  perform set_config('request.jwt.claims', json_build_object('sub', u, 'role', 'authenticated')::text, true);
end $f$;

create or replace function pg_temp.mk_booking(s uuid, r uuid, t timestamptz) returns uuid language plpgsql as $f$
declare b uuid;
begin
  insert into public.bookings (studio_id, room_id, during, status, guest_name, guest_phone, guest_email, currency,
                               total_minor, deposit_minor, price_snapshot, refund_rule_snapshot)
  values (s, r, tstzrange(t, t + interval '1 hour'), 'confirmed', 'G', '+2250700000000', 'g@example.invalid', 'XOF',
          10000, 3000, '{}', '[]') returning id into b;
  return b;
end $f$;

do $$
declare
  res text := '';
  c1 text; c2 text; c3 text; v text; j jsonb; j2 jsonb;
  u1 uuid := pg_temp.mk_user('onb1@example.invalid');
  u2 uuid := pg_temp.mk_user('onb2@example.invalid');
  u3 uuid := pg_temp.mk_user('onb3@example.invalid');
  s uuid; r1 uuid; r2 uuid; b uuid;
  week jsonb;
begin
  -- Codes and links
  c1 := public.create_signup_code('sql test 1');
  c2 := public.create_signup_code('sql test 2');
  c3 := public.create_signup_code('sql test 3');
  res := res || 'code:' || public.begin_signup(c1, 'ONB1@example.invalid', 'onb-h1') || ' ';
  res := res || 'lower_and_dashes:'
      || public.begin_signup(' ' || lower(left(c1, 4)) || '-' || lower(right(c1, 4)), 'onb2@example.invalid', 'onb-h2') || ' ';
  for i in 3..5 loop perform public.begin_signup(c1, 'onb1@example.invalid', 'onb-h' || i); end loop;
  res := res || 'sixth_send:' || public.begin_signup(c1, 'onb1@example.invalid', 'onb-h6') || ' ';
  res := res || 'wrong:' || public.begin_signup('nope-nope', 'onb1@example.invalid', 'onb-h7') || ' ';

  -- Accepting a sign-up link
  j := public.accept_invitation('onb-h1', u1);
  res := res || 'accept:' || (j->>'kind') || ' ';
  j2 := public.accept_invitation('onb-h1', u1);
  res := res || 'again:' || case when j = j2 then 'same' else 'DIFFERENT' end || ' ';
  begin perform public.accept_invitation('onb-h2', u2); v := 'ALLOWED'; exception when others then v := sqlerrm; end;
  res := res || 'other_user:' || v || ' ';
  begin perform public.accept_invitation('onb-h3', u2); v := 'ALLOWED'; exception when others then v := sqlerrm; end;
  res := res || 'other_email:' || v || ' ';
  update public.invitations set expires_at = now() - interval '1 minute' where token_hash = 'onb-h4';
  begin perform public.accept_invitation('onb-h4', u1); v := 'ALLOWED'; exception when others then v := sqlerrm; end;
  res := res || 'expired:' || v || ' ';

  -- Creating studios, as the signed-in owner
  perform pg_temp.act_as(u1);
  execute 'set local role authenticated';
  v := public.create_studio('SQL CI', 'onb-sql-ci', 'CI', 'onb1@example.invalid', null, null);
  execute 'reset role';
  select id into s from public.studios where slug = v;

  -- Staff invitations
  insert into public.invitations (kind, studio_id, email, role, token_hash, expires_at)
  values ('member', s, 'onb3@example.invalid', 'staff', 'onb-m3', now() + interval '7 days'),
         ('member', s, 'onb1@example.invalid', 'staff', 'onb-m1', now() + interval '7 days');
  perform public.accept_invitation('onb-m3', u3);
  perform public.accept_invitation('onb-m1', u1);
  res := res || 'member:' || (select role from public.studio_members where studio_id = s and user_id = u3) || ' ';
  res := res || 'owner_invited_as_staff:' || (select role from public.studio_members where studio_id = s and user_id = u1) || ' ';

  res := res || 'create_ci:' || (select concat_ws('/', currency, timezone, booking_mode, onboarding_step)
                                   from public.studios where id = s) || ' ';
  perform pg_temp.act_as(u2);
  execute 'set local role authenticated';
  perform public.claim_signup_code(lower(c2));
  perform public.create_studio('SQL FR', 'onb-sql-fr', 'FR', 'onb2@example.invalid', null, null);
  execute 'reset role';
  res := res || 'create_fr:' || (select concat_ws('/', currency, timezone, booking_mode, onboarding_step)
                                   from public.studios where slug = 'onb-sql-fr') || ' ';

  execute 'set local role authenticated';
  begin perform public.create_studio('X', 'onb-sql-x', 'FR', null, null, null); v := 'ALLOWED'; exception when others then v := sqlerrm; end;
  res := res || 'second_without_code:' || v || ' ';
  perform public.claim_signup_code(c3);
  begin perform public.create_studio('X', 'onb-sql-ci', 'FR', null, null, null); v := 'ALLOWED'; exception when others then v := sqlerrm; end;
  res := res || 'taken:' || v || ' ';
  execute 'reset role';
  res := res || 'code_after_taken:' || (select case when studio_id is null and claimed_by = u2 then 'still_free' else 'BURNT' end
                                          from public.signup_codes where code = c3) || ' ';
  execute 'set local role authenticated';
  begin perform public.create_studio('X', 'admin', 'FR', null, null, null); v := 'ALLOWED'; exception when others then v := sqlerrm; end;
  res := res || 'reserved:' || v || ' ';
  execute 'reset role';

  -- Opening hours
  insert into public.rooms (studio_id, name) values (s, 'R1') returning id into r1;
  insert into public.rooms (studio_id, name) values (s, 'R2') returning id into r2;
  insert into public.opening_hours (studio_id, room_id, weekday, start_minute, end_minute) values (s, r1, 1, 600, 700);
  select jsonb_agg(jsonb_build_object('weekday', d, 'start_minute', 600, 'end_minute', 1320)) into week
    from generate_series(1, 7) d;
  perform pg_temp.act_as(u1);
  execute 'set local role authenticated';
  perform public.set_opening_hours(s, week);
  perform public.set_opening_hours(s, week);
  res := res || 'hours:' || (select count(*) from public.opening_hours where studio_id = s and room_id is null) || ' ';
  begin perform public.set_opening_hours(s, '[]'); v := 'ALLOWED'; exception when others then v := case sqlerrm when 'hours_empty' then 'refused' else sqlerrm end; end;
  res := res || 'hours_empty:' || v || ' ';
  execute 'reset role';
  perform pg_temp.act_as(u3);
  execute 'set local role authenticated';
  begin perform public.set_opening_hours(s, week); v := 'ALLOWED'; exception when insufficient_privilege then v := 'denied'; end;
  res := res || 'hours_by_staff:' || v || ' ';
  execute 'reset role';
  res := res || 'room_hours:' || (select case count(*) when 1 then 'kept' else 'LOST' end
                                    from public.opening_hours where studio_id = s and room_id = r1) || ' ';

  -- Hiding rooms
  b := pg_temp.mk_booking(s, r1, now() + interval '3 days');
  perform pg_temp.mk_booking(s, r2, now() - interval '3 days');
  perform pg_temp.act_as(u1);
  execute 'set local role authenticated';
  begin update public.rooms set is_active = false where id = r1; v := 'ALLOWED'; exception when others then v := sqlerrm; end;
  res := res || 'hide_booked:' || v || ' ';
  execute 'reset role';

  insert into public.offerings (studio_id, kind, name, price_minor) values (s, 'hourly', 'H', 10000);
  insert into public.payment_accounts (studio_id, provider, stripe_account_id, stripe_livemode, charges_enabled)
  values (s, 'stripe', 'acct_onb_sql', false, true);
  update public.bookings set status = 'completed' where id = b;
  execute 'set local role authenticated';
  update public.studios set slug = 'onb-sql-ci2' where id = s;
  update public.studios set status = 'live' where id = s;
  begin update public.rooms set is_active = false where id = r2; v := 'ok'; exception when others then v := sqlerrm; end;
  begin update public.rooms set is_active = false where id = r1; res := res || 'hide_last_live:ALLOWED ';
    exception when others then res := res || 'hide_last_live:' || sqlerrm || ' '; end;
  res := res || 'hide_past_only:' || v || ' ';
  res := res || 'slug_draft:' || (select case slug when 'onb-sql-ci2' then 'changed' else slug end from public.studios where id = s) || ' ';
  begin update public.studios set slug = 'onb-sql-ci3' where id = s; v := 'ALLOWED';
    exception when others then v := case sqlerrm when 'slug_locked' then 'refused' else sqlerrm end; end;
  res := res || 'slug_live:' || v || ' ';

  -- Who can read what
  execute 'set local role anon';
  begin perform 1 from public.signup_codes; v := 'ALLOWED'; exception when insufficient_privilege then v := 'denied'; end;
  res := res || 'anon_codes:' || v || ' ';
  execute 'set local role authenticated';
  begin perform 1 from public.invitations; v := 'ALLOWED'; exception when insufficient_privilege then v := 'denied'; end;
  res := res || 'owner_reads_invitations:' || v || ' ';
  execute 'reset role';
  perform pg_temp.act_as(u3);
  execute 'set local role authenticated';
  begin perform * from public.studio_team(s); v := 'ALLOWED'; exception when insufficient_privilege then v := 'denied'; end;
  res := res || 'team_by_staff:' || v;
  execute 'reset role';

  raise exception 'RESULT %', res;
end $$;
