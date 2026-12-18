-- Uses its own studio, so the last-owner guard is tested whatever owners the seed studios have.
-- Run against any database (e.g. Supabase SQL editor or the MCP).
-- Everything rolls back: the block always ends by raising RESULT with the outcomes.
-- Expected: hold->confirmed:hold_status_payment_only occupied_after_update:true manual_confirmed:ok
--   manual_hold:manual_booking_status self_suspend:suspension_admin_only currency:studio_field_admin_only
--   name_update:ok domain_verified:domain_verified_by_server domain_unverified:ok
--   last_owner_delete:last_owner payment_path:hold
do $$
declare
  s uuid;
  u uuid := gen_random_uuid();
  r uuid; b uuid; res text := '';
  t0 timestamptz := '2027-02-01 10:00+00';
begin
  insert into public.studios (slug, name, country, currency, timezone)
  values ('rls-guards-test', 'Guards', 'CI', 'XOF', 'Africa/Abidjan') returning id into s;
  insert into public.rooms (studio_id, name) values (s, 'R') returning id into r;
  insert into auth.users (id, email, aud, role) values (u, 'guardtest@example.invalid', 'authenticated', 'authenticated');
  insert into public.studio_members (studio_id, user_id, role) values (s, u, 'owner');
  insert into public.bookings (studio_id, room_id, during, status, guest_name, guest_phone, guest_email, currency, total_minor, deposit_minor, price_snapshot, refund_rule_snapshot, hold_expires_at)
  values (s, r, tstzrange(t0, t0 + interval '2 hours'), 'hold', 'G', '+2250700000000', 'g@example.invalid', 'XOF', 20000, 5000, '{}', '[]', now() + interval '10 minutes')
  returning id into b;

  perform set_config('request.jwt.claims', json_build_object('sub', u, 'role', 'authenticated')::text, true);
  execute 'set local role authenticated';

  begin update public.bookings set status = 'confirmed' where id = b; res := res || 'hold->confirmed:ALLOWED '; exception when others then res := res || 'hold->confirmed:' || sqlerrm || ' '; end;
  begin update public.bookings set occupied = 'empty' where id = b; res := res || 'occupied_after_update:' || (select not isempty(occupied) from public.bookings where id = b) || ' '; exception when others then res := res || 'occ:' || sqlerrm || ' '; end;
  begin insert into public.bookings (studio_id, room_id, during, status, source, guest_name, guest_phone, guest_email, currency, total_minor, deposit_minor, price_snapshot, refund_rule_snapshot)
    values (s, r, tstzrange(t0 + interval '5 hours', t0 + interval '6 hours'), 'confirmed', 'manual', 'M', '+2250700000001', 'm@example.invalid', 'XOF', 10000, 0, '{}', '[]'); res := res || 'manual_confirmed:ok ';
    exception when others then res := res || 'manual_confirmed:' || sqlerrm || ' '; end;
  begin insert into public.bookings (studio_id, room_id, during, status, source, guest_name, guest_phone, guest_email, currency, total_minor, deposit_minor, price_snapshot, refund_rule_snapshot)
    values (s, r, tstzrange(t0 + interval '8 hours', t0 + interval '9 hours'), 'hold', 'manual', 'M', '+2250700000001', 'm@example.invalid', 'XOF', 10000, 0, '{}', '[]'); res := res || 'manual_hold:ALLOWED ';
    exception when others then res := res || 'manual_hold:' || sqlerrm || ' '; end;
  begin update public.studios set status = 'suspended' where id = s; res := res || 'self_suspend:ALLOWED '; exception when others then res := res || 'self_suspend:' || sqlerrm || ' '; end;
  begin update public.studios set currency = 'EUR' where id = s; res := res || 'currency:ALLOWED '; exception when others then res := res || 'currency:' || sqlerrm || ' '; end;
  begin update public.studios set name = name where id = s; res := res || 'name_update:ok '; exception when others then res := res || 'name_update:' || sqlerrm || ' '; end;
  begin insert into public.studio_domains (hostname, studio_id, verified_at) values ('guard-test.example', s, now()); res := res || 'domain_verified:ALLOWED '; exception when others then res := res || 'domain_verified:' || sqlerrm || ' '; end;
  begin insert into public.studio_domains (hostname, studio_id) values ('guard-test.example', s); res := res || 'domain_unverified:ok '; exception when others then res := res || 'domain_unverified:' || sqlerrm || ' '; end;
  begin delete from public.studio_members where user_id = u; res := res || 'last_owner_delete:ALLOWED '; exception when others then res := res || 'last_owner_delete:' || sqlerrm || ' '; end;
  execute 'reset role';
  res := res || 'payment_path:' || (select status from public.bookings where id = b);
  raise exception 'RESULT %', res;
end $$;
