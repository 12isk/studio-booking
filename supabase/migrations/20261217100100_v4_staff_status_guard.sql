-- Review fix (2026-12-17): staff could still reopen a declined / cancelled booking, or approve a request,
-- with a direct update (RLS allows member updates), leaving its refund in the queue or skipping the
-- 'started' check. Dashboard users may now change a booking's status only confirmed -> completed;
-- every other status change goes through the security-definer RPCs.
create or replace function public.bookings_staff_guard() returns trigger
language plpgsql set search_path = '' as $$
begin
  if current_user <> 'authenticated' then return new; end if;
  if tg_op = 'INSERT' then
    if new.status not in ('pending_approval','confirmed') then
      raise exception 'manual_booking_status';
    end if;
    return new;
  end if;
  if new.studio_id <> old.studio_id then raise exception 'booking_studio_immutable'; end if;
  if new.status is distinct from old.status then
    if old.status in ('hold','expired') or new.status in ('hold','expired') then
      raise exception 'hold_status_payment_only';
    end if;
    if not (old.status = 'confirmed' and new.status = 'completed') then
      raise exception 'status_via_rpc_only';
    end if;
  end if;
  return new;
end $$;
