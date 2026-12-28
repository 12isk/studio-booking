\set s random(1, 200)
\set d random(0, 25)
select * from public.busy_ranges(md5('studio' || :s)::uuid, now() + :d * interval '1 day', now() + (:d + 2) * interval '1 day');
