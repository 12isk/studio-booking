\set s random(1, 200)
\set n random(0, 149)
select id, reference, status, during from public.bookings where studio_id = md5('studio' || :s)::uuid and guest_phone = '+22507' || lpad((:s * 1000 + :n)::text, 8, '0') and status in ('hold','pending_approval','confirmed','cancelled_by_client','cancelled_by_studio','declined') order by during limit 50;
