\set s random(1, 200)
\set n random(0, 149)
select status, hold_expires_at, created_at from public.bookings where studio_id = md5('studio' || :s)::uuid and source = 'online' and (guest_phone = '+22507' || lpad((:s * 1000 + :n)::text, 8, '0') or guest_email = 'guest' || (:s * 1000 + :n) || '@load.invalid') and (created_at >= now() - interval '1 hour' or (status = 'hold' and hold_expires_at > now()));
