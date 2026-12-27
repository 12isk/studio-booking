-- Custom domains (v17_custom_domains): only the platform admin adds or removes one, it is logged, and the public sees it
-- only once the server has marked it as working. Everything rolls back: the block always ends by raising RESULT.
-- Expected:
--   owner_adds:denied anon_adds:denied admin_adds:ok twice:domain_taken public_before:0 admin_verifies:refused
--   public_after_server:1 owner_removes:denied wrong_studio:domain_missing removed:0 log:add_domain+remove_domain
do $$
declare
  o uuid := gen_random_uuid(); a uuid := gen_random_uuid(); s uuid; s2 uuid; r text := ''; n int; h text := 'reserver.test-' || left(gen_random_uuid()::text, 8) || '.ci';
begin
  insert into auth.users (id, email, aud, role) values (o, 'o-' || o || '@example.invalid', 'authenticated', 'authenticated'), (a, 'a-' || a || '@example.invalid', 'authenticated', 'authenticated');
  insert into public.platform_admins (user_id) values (a);
  insert into public.studios (slug, name, country, currency, timezone, booking_mode) values ('t-' || left(o::text, 8), 'T', 'CI', 'XOF', 'Africa/Abidjan', 'instant') returning id into s;
  insert into public.studios (slug, name, country, currency, timezone, booking_mode) values ('u-' || left(a::text, 8), 'U', 'CI', 'XOF', 'Africa/Abidjan', 'instant') returning id into s2;
  insert into public.studio_members (studio_id, user_id, role) values (s, o, 'owner');

  perform set_config('request.jwt.claims', jsonb_build_object('sub', o, 'role', 'authenticated', 'aal', 'aal1')::text, true);
  set local role authenticated;
  begin perform public.admin_add_domain(s, h); r := r || 'owner_adds:ok '; exception when others then r := r || 'owner_adds:denied '; end;
  reset role; set local role anon;
  begin perform public.admin_add_domain(s, h); r := r || 'anon_adds:ok '; exception when others then r := r || 'anon_adds:denied '; end;

  reset role;
  perform set_config('request.jwt.claims', jsonb_build_object('sub', a, 'role', 'authenticated', 'aal', 'aal2')::text, true);
  set local role authenticated;
  begin perform public.admin_add_domain(s, h); r := r || 'admin_adds:ok '; exception when others then r := concat(r, 'admin_adds:', sqlerrm, ' '); end;
  begin perform public.admin_add_domain(s2, h); r := r || 'twice:ok '; exception when others then r := concat(r, 'twice:', sqlerrm, ' '); end;
  reset role; set local role anon;
  select count(*) into n from public.studio_domains where hostname = h; r := concat(r, 'public_before:', n, ' ');
  reset role; set local role authenticated;
  begin update public.studio_domains set verified_at = now() where hostname = h; r := r || 'admin_verifies:ok '; exception when others then r := r || 'admin_verifies:refused '; end;
  reset role;
  update public.studio_domains set verified_at = now() where hostname = h;
  set local role anon;
  select count(*) into n from public.studio_domains where hostname = h; r := concat(r, 'public_after_server:', n, ' ');

  reset role;
  perform set_config('request.jwt.claims', jsonb_build_object('sub', o, 'role', 'authenticated', 'aal', 'aal1')::text, true);
  set local role authenticated;
  begin perform public.admin_remove_domain(s, h); r := r || 'owner_removes:ok '; exception when others then r := r || 'owner_removes:denied '; end;
  reset role;
  perform set_config('request.jwt.claims', jsonb_build_object('sub', a, 'role', 'authenticated', 'aal', 'aal2')::text, true);
  set local role authenticated;
  begin perform public.admin_remove_domain(s2, h); r := r || 'wrong_studio:ok '; exception when others then r := concat(r, 'wrong_studio:', sqlerrm, ' '); end;
  perform public.admin_remove_domain(s, h);
  reset role;
  select count(*) into n from public.studio_domains where hostname = h; r := concat(r, 'removed:', n, ' ');
  r := concat(r, 'log:', (select string_agg(action, '+' order by action) from public.admin_log where studio_id = s));
  raise exception 'RESULT %', r;
end $$;
