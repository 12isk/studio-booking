\set s random(1, 200)
\set d random(-60, 20)
begin; set local role authenticated; select set_config('request.jwt.claims', json_build_object('sub', md5('user' || :s)::uuid, 'role', 'authenticated', 'aal', 'aal1')::text, true);
select id, room_id, during, status, guest_name, reference, source, hold_expires_at from public.bookings where studio_id = md5('studio' || :s)::uuid and status in ('hold','pending_approval','confirmed') and during && tstzrange(now() + :d * interval '1 day', now() + (:d + 7) * interval '1 day');
commit;
