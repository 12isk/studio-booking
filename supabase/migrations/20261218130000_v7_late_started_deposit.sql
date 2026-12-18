-- Review fix for v7_deferred_minors: a manual deposit seen after the session started must still be recorded
-- (the guest's money is in the studio's account) and go back to the guest, instead of being refused.
-- The booking is not confirmed: an open hold is closed as expired, and a late_payment refund is queued
-- (manual_required, shown in /remboursements). A second click answers 'duplicate'.
create or replace function public.confirm_manual_deposit(p_booking uuid, p_method text, p_reference text)
returns text language plpgsql security definer set search_path = '' as $$
declare
  v_studio uuid;
  v_start  timestamptz;
  v_pay    public.payments;
begin
  select studio_id, lower(during) into v_studio, v_start from public.bookings where id = p_booking for update;
  if v_studio is null or not public.is_member(v_studio) then
    raise exception 'not_allowed' using errcode = '42501';
  end if;
  if p_method is null or p_method not in ('wave','orange_money','mtn_momo','moov_money','bank_transfer','cash') then
    raise exception 'bad_method' using errcode = '22023';
  end if;
  -- 'succeeded' is included so a second click returns 'duplicate' from apply_payment_success().
  select * into v_pay from public.payments
   where booking_id = p_booking and provider = 'manual'
   order by created_at desc limit 1;
  if v_pay.id is null then
    raise exception 'no_manual_payment' using errcode = 'P0002';
  end if;
  if v_start <= now() and v_pay.status <> 'succeeded' then
    update public.payments
       set status = 'succeeded', provider_payment_id = nullif(trim(p_reference), ''), method = p_method, succeeded_at = now()
     where id = v_pay.id;
    update public.bookings set status = 'expired' where id = p_booking and status = 'hold';
    perform public.queue_refund(p_booking, 'late_payment', 100);
    return 'refund_late_started';
  end if;
  return public.apply_payment_success(v_pay.id, nullif(trim(p_reference), ''), p_method, null);
end $$;
revoke all on function public.confirm_manual_deposit(uuid, text, text) from public, anon;
grant execute on function public.confirm_manual_deposit(uuid, text, text) to authenticated;
