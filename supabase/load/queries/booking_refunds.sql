\set s random(1, 200)
\set n random(0, 499)
begin; set local role authenticated; select set_config('request.jwt.claims', json_build_object('sub', md5('user' || :s)::uuid, 'role', 'authenticated', 'aal', 'aal1')::text, true);
select id, amount_minor, status, reason from public.refunds where booking_id = md5('booking' || :s || '-1-' || :n)::uuid order by created_at;
commit;
