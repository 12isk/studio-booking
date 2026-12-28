\set s random(1, 200)
select id, reference, during, status, guest_name, guest_phone, room_id from public.bookings where studio_id = md5('studio' || :s)::uuid and status in ('confirmed','pending_approval','completed') and during && tstzrange(now() - interval '30 days', now() + interval '180 days');
