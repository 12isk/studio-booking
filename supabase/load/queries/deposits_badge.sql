\set s random(1, 200)
begin; set local role authenticated; select set_config('request.jwt.claims', json_build_object('sub', md5('user' || :s)::uuid, 'role', 'authenticated', 'aal', 'aal1')::text, true);
select count(*) from public.payments where studio_id = md5('studio' || :s)::uuid and provider = 'manual' and status = 'pending' and created_at >= now() - interval '6 days';
commit;
