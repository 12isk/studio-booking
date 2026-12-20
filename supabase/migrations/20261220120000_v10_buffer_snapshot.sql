-- Owners can now change the pause between sessions. bookings_before_write recomputed occupied with today's pause on
-- every update, so after a raise, any write to a booking made back to back hit no_double_booking: approvals failed,
-- and a paid deposit was refunded as "slot taken". The pause is now fixed when the booking is made or moved.
create or replace function public.bookings_before_write() returns trigger
language plpgsql security definer set search_path = '' as $$
declare v_buffer int;
begin
  if tg_op = 'UPDATE' and new.during = old.during and new.room_id = old.room_id and new.studio_id = old.studio_id then
    new.occupied := old.occupied;  -- never what the caller sent
    return new;
  end if;
  select buffer_minutes into v_buffer from public.studios where id = new.studio_id;
  new.occupied := tstzrange(lower(new.during),
                            upper(new.during) + make_interval(mins => v_buffer), '[)');
  if tg_op = 'INSERT' then
    update public.bookings set status = 'expired'
     where room_id = new.room_id and status = 'hold' and hold_expires_at < now();
  end if;
  return new;
end $$;
