-- occupied is always recomputed by bookings_before_write(); the default only lets inserts omit it.
alter table public.bookings alter column occupied set default 'empty'::tstzrange;
